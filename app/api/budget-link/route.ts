import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { databaseFetch, masterDatabaseConfig, supabaseRest,commitNeonOperationalState,PRIMARY_DATABASE_URL } from "../../../lib/supabase-rest";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { budgetLinkId, budgetLinkPayload, budgetVersion, checkBudgetSnapshot, currentPublicBudget, decideBudget, type BudgetLinkPayload } from "../../../lib/budget-link";
import { loadAutonomousState } from "../../../lib/proar-autonomous-store";
import { tryPublicQuoteConversion } from "../../../lib/proar-public-quote-conversion-store";
import { persistedPublicQuoteOrder } from "../../../lib/proar-public-quote-conversion";
import { createBudgetPdf } from "../../../lib/proar-budget-pdf";
import { parseCompanyReportLogo } from "../../../lib/company-report-logo";
import { commitJsonState } from "../../../lib/state-commit";
import {optionReleaseId,optionReleaseStatus,readOptionRelease,transitionOptionRelease,type OptionRelease} from "../../../lib/budget-option-release";
import {decideOptionPublicLink,issueOptionPublicLink,optionPublicLinkId,publicOptionView,readOptionPublicLink,validOptionToken,type OptionPublicLink} from "../../../lib/budget-option-public-link";
import {planOptionImport,sameOptionImport} from "../../../lib/budget-option-import";
import {prepareOperationalState,independentOperationalRows} from "../../../lib/operational-ledger";
import {prepareBudgetOptionsOffer} from "../../../lib/budget-option-offer";
import {commercialDiscountLimit,validBudgetConversionApproval} from "../../../lib/budget-approval-risk";

export const maxDuration=120;
const headers=(key:string)=>({apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"});
const brazilDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const publicView=(payload:BudgetLinkPayload)=>{const {companyId:_c,budgetId:_b,revision:_r,...rest}=payload;void _c;void _b;void _r;return rest;};
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
type Stored={id:string;payload:BudgetLinkPayload};
const cast=(p:BudgetLinkPayload)=>p as unknown as Record<string,unknown>;
async function fetchRows(url:string,key:string,query:string){
 const response=await databaseFetch(url+"/rest/v1/proar_state?"+query,{headers:headers(key),cache:"no-store"});
 if(!response.ok)throw Error("Base de orçamentos indisponível.");
 const rows=await response.json();if(!Array.isArray(rows))throw Error("Base de orçamentos indisponível.");
 return rows as Stored[];
}
async function byToken(url:string,key:string,token:string){
 if(!/^[A-Za-z0-9_-]{20,80}$/.test(token))return null;
 const rows=await fetchRows(url,key,"id=like.budgetlink-*&payload->>token=eq."+encodeURIComponent(token)+"&select=id,payload&limit=2");
 const row=rows.length===1?rows[0]:null;
 return row&&validId(row.payload?.companyId)&&validId(row.payload?.budgetId)&&row.id===budgetLinkId(row.payload.companyId,row.payload.budgetId)&&row.payload.token===token?row:null;
}
async function companyIdentity(companyId:string){
 const res=await supabaseRest("proar_companies?select=id,status,legal_name,trade_name,cnpj,phone&id=eq."+encodeURIComponent(companyId)+"&limit=2");
 const rows=res.ok?await res.json():null;const company=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 if(company?.id!==companyId||company.status!=="active"||!(company.trade_name||company.legal_name))throw Error("Empresa indisponível.");
 return {id:companyId,name:String(company.trade_name||company.legal_name),phone:company.phone?String(company.phone).slice(0,30):undefined,cnpj:company.cnpj?String(company.cnpj).slice(0,30):undefined};
}
async function liveBudget(companyId:string,budgetId:string,readConverted=false){
 const {state}=await loadAutonomousState(companyId);
 const modules=state.moduleRecords;
 const quote=currentPublicBudget(modules["Orçamentos"]||[],state.customers,budgetId,brazilDay(),readConverted);
 if(quote.optionImportProof)throw Error("Este aceite foi registrado pelo link de alternativas.");
 // Recheck against current cost/margin evidence, not only a stale status badge.
 // Already-converted customer receipts remain available; no new approval proceeds on them.
 if(!readConverted){
  const catalog=[...(modules.Produtos||[]),...(modules.Serviços||[])].map(row=>({...row,id:String(row.id)}));
  if(!validBudgetConversionApproval(quote,catalog,modules["Aprovações"]||[],commercialDiscountLimit(modules.Funcionários||[],quote.commercialPriceOwner)))throw Error("Orçamento aguardando aprovação gerencial atualizada.");
 }
 return quote;
}
async function liveOptionPlan(companyId:string,budgetId:string,storage?:Awaited<ReturnType<typeof loadAutonomousState>>){
 const company=await companyIdentity(companyId),{state}=storage??await loadAutonomousState(companyId),modules=state.moduleRecords;
 const budgets=modules["Orçamentos"]||[],matches=budgets.filter(row=>row.id===budgetId);
 if(matches.length!==1)throw Error("Rascunho não encontrado de forma única.");
 const catalog=[...(modules.Produtos||[]),...(modules.Serviços||[])].map(row=>({...row,id:String(row.id)}));
 return prepareBudgetOptionsOffer({company,budgets,customers:state.customers,budgetId,today:brazilDay(),catalog,discountLimit:commercialDiscountLimit(modules.Funcionários||[],matches[0].commercialPriceOwner)});
}
async function loadOptionRelease(url:string,key:string,companyId:string,budgetId:string){
 const id=optionReleaseId(companyId,budgetId);
 const response=await databaseFetch(url+"/rest/v1/proar_state?id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2",{headers:headers(key),cache:"no-store"});
 if(!response.ok)throw Error("Base de liberação indisponível.");
 const rows=await response.json();
 if(!Array.isArray(rows)||rows.length>1||rows.length===1&&rows[0].id!==id)throw Error("Registro de liberação exige revisão.");
 return rows.length?readOptionRelease(rows[0].payload,companyId,budgetId):null;
}
async function loadOptionLink(url:string,key:string,companyId:string,budgetId:string){
 const id=optionPublicLinkId(companyId,budgetId),rows=await fetchRows(url,key,"id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2");
 if(rows.length>1||rows.length===1&&rows[0].id!==id)throw Error("Vínculo exige revisão.");
 return rows.length?readOptionPublicLink(rows[0].payload,companyId,budgetId):null;
}
async function optionByToken(url:string,key:string,token:unknown){
 if(!validOptionToken(token))return null;
 const rows=await fetchRows(url,key,"id=like.budgetoptionlink-*&payload->>token=eq."+encodeURIComponent(token)+"&select=id,payload&limit=2");
 if(rows.length!==1)return null;
 const {id,payload}=rows[0];
 if(!validId(payload?.companyId)||!validId(payload?.budgetId)||id!==optionPublicLinkId(payload.companyId,payload.budgetId))return null;
 const row=readOptionPublicLink(payload,payload.companyId,payload.budgetId);
 return row.token===token?row:null;
}
async function importedOptionReceipt(row:OptionPublicLink){
 if(row.decision?.decision!=="Aprovado")return null;
 const {state}=await loadAutonomousState(row.companyId),matches=(state.moduleRecords["Orçamentos"]||[]).filter(b=>b.id===row.budgetId);
 if(matches.length!==1||!matches[0].optionImportProof)return null;
 const budget=matches[0],proof=budget.optionImportProof as Record<string,unknown>,d=row.decision;
 if(proof.offerVersion!==row.version||proof.releaseRevision!==row.releaseRevision||proof.responseRevision!==row.revision||proof.selectedTier!==d.selectedTier||proof.label!==d.label||proof.total!==d.total||proof.acceptedAt!==d.at||proof.acceptedBy!==d.name||proof.budgetVersion!==budgetVersion(budget)||budget.value!==d.total)return null;
 const company=await companyIdentity(row.companyId),p=budgetLinkPayload(budget,company,"");
 return {companyName:p.companyName,companyPhone:p.companyPhone,companyCnpj:p.companyCnpj,client:p.client,reference:p.reference,validUntil:p.validUntil,paymentMethod:p.paymentMethod,notes:p.notes,version:row.version,releaseRevision:row.releaseRevision,options:[{tier:d.selectedTier,label:d.label,total:p.total,discount:p.discount??0,surcharge:p.surcharge??0,otherCharges:p.otherCharges??0,items:p.items}],decision:d,imported:true};
}
async function activeOptionView(url:string,key:string,row:OptionPublicLink){
 const plan=await liveOptionPlan(row.companyId,row.budgetId),release=await loadOptionRelease(url,key,row.companyId,row.budgetId);
 return {plan,release,view:publicOptionView(row,plan,release)};
}
async function saveOptionLink(url:string,key:string,prior:OptionPublicLink|null,next:OptionPublicLink){
 const result=await commitJsonState(databaseFetch,url,headers(key),optionPublicLinkId(next.companyId,next.budgetId),prior as unknown as Record<string,unknown>|null,next as unknown as Record<string,unknown>);
 if(!result.ok)throw Error("Operação não confirmada. Atualize antes de repetir.");
 const saved=readOptionPublicLink(result.payload,next.companyId,next.budgetId);
 if(saved.revision!==next.revision||saved.token!==next.token||saved.releaseRevision!==next.releaseRevision||saved.version!==next.version||Boolean(saved.decision)!==Boolean(next.decision)||["decision","name","at","selectedTier","label","total"].some(field=>saved.decision?.[field as keyof NonNullable<OptionPublicLink["decision"]>]!==next.decision?.[field as keyof NonNullable<OptionPublicLink["decision"]>]))throw Error("Operação não confirmada. Atualize antes de repetir.");
 return saved;
}
const optionReviewView=(plan:Awaited<ReturnType<typeof liveOptionPlan>>,prior:OptionRelease|null)=>({ready:plan.ready,version:plan.version,releaseRevision:prior?.revision??0,releaseState:optionReleaseStatus(prior,plan),releaseActor:prior?.actor,releaseAt:prior?.at,options:plan.tiers.map(tier=>({label:tier.visible.label,total:tier.visible.total,status:tier.status,reason:tier.reason}))});
function roleAllowed(session: {entitledModules?:unknown;role:string}){
 return (!Array.isArray(session.entitledModules)||session.entitledModules.includes("Orçamentos"))&&!/^(tecnico|prestador)/.test(session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase());
}
async function save(url:string,key:string,id:string,previous:BudgetLinkPayload|null,payload:BudgetLinkPayload){
 return commitJsonState(databaseFetch,url,headers(key),id,previous?cast(previous):null,cast(payload));
}
/** Every link is scoped to a saved tenant budget, not client-submitted prices. */
export async function GET(request:NextRequest){
 const {url,key}=masterDatabaseConfig();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 try{
  if(request.nextUrl.searchParams.has("optionToken")){
   const row=await optionByToken(url,key,request.nextUrl.searchParams.get("optionToken"));
   if(!row)return reply({error:"Proposta não encontrada ou link desativado."},404);
   const receipt=await importedOptionReceipt(row);return reply({offer:receipt??(await activeOptionView(url,key,row)).view});
  }
  if(request.nextUrl.searchParams.has("optionsPreview")){
   const auth=requirePermission(request,"comercial.editar");
   if(!auth.ok)return reply({error:auth.error},auth.status);
   if(!roleAllowed(auth.session))return reply({error:"Sem permissão para orçamentos."},403);
   const scope=sessionCompany(auth.session);if(!scope.ok)return reply({error:scope.error},scope.status);
   const budgetId=request.nextUrl.searchParams.get("optionsPreview");
   if(!validId(budgetId))return reply({error:"Orçamento inválido."},422);
   try{
    const plan=await liveOptionPlan(scope.companyId,budgetId),prior=await loadOptionRelease(url,key,scope.companyId,budgetId);
    return reply(optionReviewView(plan,prior));
   }catch(error){return reply({error:error instanceof Error?error.message:"Confira as alternativas salvas."},409);}
  }
  if(request.nextUrl.searchParams.get("list")==="1"){
   const auth=requirePermission(request,"comercial.editar");
   if(!auth.ok)return reply({error:auth.error},auth.status);
   if(!roleAllowed(auth.session))return reply({error:"Sem permissão para orçamentos."},403);
   const scope=sessionCompany(auth.session);if(!scope.ok)return reply({error:scope.error},scope.status);
   const prefix=budgetLinkId(scope.companyId,"").replace(/budget$/,"");
   const rows=await fetchRows(url,key,"id=like."+encodeURIComponent(prefix)+"*&select=id,payload");
   const {state}=await loadAutonomousState(scope.companyId);
   const links=rows.flatMap(({id,payload:p})=>{
    if(p?.companyId!==scope.companyId||!validId(p.budgetId)||id!==budgetLinkId(scope.companyId,p.budgetId))return [];
    const records=(state.moduleRecords["Orçamentos"]||[]).filter(b=>b.id===p.budgetId);
    if(records.length!==1||budgetVersion(records[0])!==p.version)return [];
    return [{budgetId:p.budgetId,token:p.token,version:p.version,decision:p.decision?.version===p.version?p.decision:null}];
   });
   return reply({links});
  }
  const row=await byToken(url,key,request.nextUrl.searchParams.get("token")?.trim()||"");
  if(!row)return reply({error:"Orçamento não encontrado ou link desativado."},404);
  await companyIdentity(row.payload.companyId);
  const opened=row.payload.decision?.openWorkOrder===true?persistedPublicQuoteOrder((await loadAutonomousState(row.payload.companyId)).state,row.payload):null;
  const record=await liveBudget(row.payload.companyId,row.payload.budgetId,Boolean(opened));
  checkBudgetSnapshot(row.payload,record);
  if(request.nextUrl.searchParams.get("format")==="pdf"){
   const version=request.nextUrl.searchParams.get("version");
   if(!version||version!==row.payload.version)return reply({error:"A versão exibida mudou. Recarregue o orçamento."},409);
   const response=await supabaseRest("proar_companies?select=id,status,legal_name,trade_name,cnpj,address,city,state,zip_code,phone,whatsapp,email,state_registration,municipal_registration,logo_path&id=eq."+encodeURIComponent(row.payload.companyId)+"&limit=2");
   const list=response.ok?await response.json():null,brand=Array.isArray(list)&&list.length===1?list[0]:null;
   if(!brand||brand.id!==row.payload.companyId||brand.status!=="active")return reply({error:"Papel timbrado indisponível."},409);
   const field=(v:unknown)=>typeof v==="string"?v.trim().slice(0,200):undefined;
   const profile={legalName:field(brand.legal_name),tradeName:field(brand.trade_name),cnpj:field(brand.cnpj),address:field(brand.address),city:field(brand.city),state:field(brand.state),zipCode:field(brand.zip_code),phone:field(brand.phone),whatsapp:field(brand.whatsapp),email:field(brand.email),stateRegistration:field(brand.state_registration),municipalRegistration:field(brand.municipal_registration),logo:parseCompanyReportLogo(brand.logo_path)||undefined};
   // Recheck the active snapshot after the brand lookup, never download an
   // expired or replaced quote from a previous screen.
   const fresh=await byToken(url,key,row.payload.token);
   if(!fresh||fresh.payload.companyId!==row.payload.companyId||fresh.payload.budgetId!==row.payload.budgetId||fresh.payload.version!==version)return reply({error:"Orçamento atualizado. Solicite o link vigente."},409);
   checkBudgetSnapshot(fresh.payload,await liveBudget(fresh.payload.companyId,fresh.payload.budgetId,Boolean(opened)),version);
   const {bytes}=createBudgetPdf(fresh.payload,profile);
   return new Response(bytes,{headers:{"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=orcamento-proar.pdf","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive"}});
  }
  return reply({budget:{...publicView(row.payload),...(opened?{workOrderOpened:true}:{})},today:brazilDay()});
 }catch{return reply({error:"Orçamento indisponível ou atualizado. Solicite o link vigente à empresa."},409);}
}
export async function PUT(request:NextRequest){
 const auth=requirePermission(request,"comercial.editar");if(!auth.ok)return reply({error:auth.error},auth.status);
 if(!roleAllowed(auth.session))return reply({error:"Sem permissão para orçamentos."},403);
 const scope=sessionCompany(auth.session);if(!scope.ok)return reply({error:scope.error},scope.status);
 const {url,key}=masterDatabaseConfig();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 const body=await request.json().catch(()=>null) as {budget?:Record<string,unknown>;optionsRelease?:{budgetId?:unknown;action?:unknown;version?:unknown;revision?:unknown;confirmed?:unknown};optionsLink?:{budgetId?:unknown;version?:unknown;releaseRevision?:unknown;confirmed?:unknown};optionsImport?:{budgetId?:unknown;version?:unknown;releaseRevision?:unknown;responseRevision?:unknown;confirmed?:unknown}}|null;
 if(body?.optionsImport){
  const cmd=body.optionsImport;
  if(!validId(cmd.budgetId)||cmd.confirmed!==true)return reply({error:"Confirme a resposta para importar."},422);
  try{
   const companyId=scope.companyId,budgetId=cmd.budgetId,storage=await loadAutonomousState(companyId),state=storage.state,rows=state.moduleRecords["Orçamentos"]||[];
   const matches=rows.filter(row=>row.id===budgetId);
   if(matches.length!==1)throw Error("Orçamento não encontrado de forma única.");
   const link=await loadOptionLink(url,key,companyId,budgetId);if(!link)throw Error("Não há resposta registrada.");
   const prior=matches[0];
   // A retry after a confirmed import cannot create another order, receipt or mutation.
   if(prior.optionImportProof){
    const proof=prior.optionImportProof as Record<string,unknown>;
    if(proof.offerVersion===cmd.version&&proof.releaseRevision===cmd.releaseRevision&&proof.responseRevision===cmd.responseRevision&&proof.offerVersion===link.version&&proof.releaseRevision===link.releaseRevision&&proof.responseRevision===link.revision&&proof.budgetVersion===budgetVersion(prior)&&proof.selectedTier===link.decision?.selectedTier&&proof.total===link.decision?.total)return reply({saved:true,imported:true,budgetId});
    throw Error("O aceite importado exige conferência.");
   }
   const plan=await liveOptionPlan(companyId,budgetId,storage),release=await loadOptionRelease(url,key,companyId,budgetId),now=new Date().toISOString();
   const row=planOptionImport({budget:prior,plan,release,link,actor:auth.session.username,now,version:cmd.version,releaseRevision:cmd.releaseRevision,responseRevision:cmd.responseRevision,confirmed:cmd.confirmed});
   const next={...state,moduleRecords:{...state.moduleRecords,"Orçamentos":rows.map(item=>item.id===budgetId?row:item)}};
   const validated=prepareOperationalState(state,next,{username:auth.session.username,displayName:auth.session.displayName,can:p=>p==="comercial.editar"},now,undefined,undefined,row);
   // No other business module, OS, customer or financial record may change.
   const checked=(validated.moduleRecords?.["Orçamentos"]||[]).filter(item=>item.id===budgetId);
   if(checked.length!==1||!sameOptionImport(checked[0],row)||!sameOptionImport(validated.serviceOrders,state.serviceOrders)||!sameOptionImport(validated.customers,state.customers))throw Error("A importação exige revisão da base.");
   for(const key of new Set([...Object.keys(state.moduleRecords),...Object.keys(validated.moduleRecords||{})]))if(!["Orçamentos","Auditoria operacional"].includes(key)&&!sameOptionImport(state.moduleRecords[key]??[],validated.moduleRecords?.[key]??[]))throw Error("A importação alteraria outros módulos.");
   const [fresh,latestRelease,latestLink]=await Promise.all([liveOptionPlan(companyId,budgetId),loadOptionRelease(url,key,companyId,budgetId),loadOptionLink(url,key,companyId,budgetId)]);
   if(!latestLink||!sameOptionImport(link,latestLink)||!sameOptionImport(release,latestRelease)||fresh.version!==plan.version||!fresh.ready)throw Error("A resposta ou a liberação mudou. Confira novamente.");
   const revision=Number(state._revision),payload={...validated,_companyId:companyId,_revision:revision+1,_updatedAt:now};
   const saved=storage.db.url===PRIMARY_DATABASE_URL?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(companyId,payload,state)):await (async()=>{
    const r=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:now})});if(!r.ok)return null;const records=await r.json();return Array.isArray(records)&&records.length===1?records[0].payload:null;
   })();
   const confirmed=(saved?.moduleRecords?.["Orçamentos"]||[]).filter((item:Record<string,unknown>)=>item.id===budgetId);
   if(confirmed.length!==1||!sameOptionImport(confirmed[0],row))throw Error("Gravação não confirmada. Consulte o orçamento antes de repetir.");
   return reply({saved:true,imported:true,budgetId});
  }catch(error){return reply({error:error instanceof Error?error.message:"Importação não confirmada."},409);}
 }
 if(body?.optionsLink){
  const cmd=body.optionsLink;
  if(!validId(cmd.budgetId)||cmd.confirmed!==true)return reply({error:"Confirme a versão para criar o link."},422);
  try{
   const companyId=scope.companyId,budgetId=cmd.budgetId,plan=await liveOptionPlan(companyId,budgetId),release=await loadOptionRelease(url,key,companyId,budgetId),prior=await loadOptionLink(url,key,companyId,budgetId);
   const next=issueOptionPublicLink({companyId,budgetId,plan,release,prior,version:cmd.version,releaseRevision:cmd.releaseRevision,confirmed:cmd.confirmed,token:randomBytes(24).toString("base64url")});
   await activeOptionView(url,key,next.record);
   const saved=next.changed?await saveOptionLink(url,key,prior,next.record):next.record;
   const final=await activeOptionView(url,key,saved);
   return reply({saved:true,token:saved.token,version:saved.version,releaseRevision:saved.releaseRevision,decision:final.view.decision,responseRevision:saved.revision});
  }catch(error){return reply({error:error instanceof Error?error.message:"Não foi possível criar o link."},409);}
 }
 if(body?.optionsRelease){
  const command=body.optionsRelease;
  if(!validId(command.budgetId)||!["release","revoke"].includes(String(command.action))||command.confirmed!==true)return reply({error:"Confirme a operação de liberação."},422);
  try{
   const budgetId=command.budgetId,plan=await liveOptionPlan(scope.companyId,budgetId),prior=await loadOptionRelease(url,key,scope.companyId,budgetId);
   const next=transitionOptionRelease({companyId:scope.companyId,budgetId,plan,prior,actor:auth.session.username,now:new Date().toISOString(),action:command.action as "release"|"revoke",expectedRevision:command.revision,expectedVersion:command.version,confirmed:command.confirmed});
   // Fresh evidence before the independent CAS. A subsequent ERP edit invalidates
   // the release on every read; it never modifies the proposal or acceptance.
   const fresh=await liveOptionPlan(scope.companyId,budgetId);
   if(fresh.version!==plan.version||command.action==="release"&&!fresh.ready)return reply({error:"As condições mudaram. Confira novamente."},409);
   if(next.changed){
    const result=await commitJsonState(databaseFetch,url,headers(key),optionReleaseId(scope.companyId,budgetId),prior as unknown as Record<string,unknown>|null,next.record as unknown as Record<string,unknown>);
    if(!result.ok)return reply({error:"Liberação não confirmada. Atualize antes de repetir."},result.conflict?409:503);
    const saved=readOptionRelease(result.payload,scope.companyId,budgetId);
    if(saved.revision!==next.record.revision||saved.version!==next.record.version||saved.state!==next.record.state||saved.actor!==next.record.actor||saved.at!==next.record.at)return reply({error:"Liberação não confirmada. Atualize antes de repetir."},409);
   }
   const final=await liveOptionPlan(scope.companyId,budgetId);
   return reply(optionReviewView(final,next.record));
  }catch(error){return reply({error:error instanceof Error?error.message:"Não foi possível conferir a liberação."},409);}
 }

 if(!body?.budget||!validId(body.budget.id))return reply({error:"Orçamento inválido."},422);
 try{
  const company=await companyIdentity(scope.companyId),record=await liveBudget(scope.companyId,body.budget.id);
  if(budgetVersion(record)!==budgetVersion(body.budget))return reply({error:"O orçamento mudou. Salve e recarregue antes de publicar o link."},409);
  const id=budgetLinkId(scope.companyId,record.id),rows=await fetchRows(url,key,"id=eq."+encodeURIComponent(id)+"&select=id,payload&limit=2");
  if(rows.length>1||rows[0]&&(rows[0].payload.companyId!==scope.companyId||rows[0].payload.budgetId!==record.id))return reply({error:"Vínculo do orçamento precisa de revisão."},409);
  const previous=rows[0]?.payload??null,version=budgetVersion(record);
  if(previous?.version===version&&previous.token)return reply({saved:true,token:previous.token,decision:previous.decision??null,version});
  // Rotate token when the quote changes: a link for the old scope must not silently approve the new scope.
  const payload=budgetLinkPayload(record,company,randomBytes(24).toString("base64url"),previous);
  const result=await save(url,key,id,previous,payload);
  if(!result.ok)return reply({error:"O orçamento foi alterado simultaneamente. Atualize antes de tentar novamente."},result.conflict?409:503);
  return reply({saved:true,token:payload.token,decision:payload.decision??null,version:payload.version});
 }catch(error){return reply({error:error instanceof Error?error.message:"Não foi possível publicar o link."},409);}
}
/** Customer acceptance is explicit and binds the displayed version. First
 * writer wins; competing requests cannot overwrite its decision. Opening an
 * unscheduled OS is a separately authorized and default-off test pilot. */
export async function POST(request:NextRequest){
 const {url,key}=masterDatabaseConfig();if(!url||!key)return reply({error:"Base de dados indisponível."},503);
 const body=await request.json().catch(()=>null) as {token?:string;version?:string;decision?:string;name?:string;comment?:string;confirmed?:boolean;authorizeWorkOrder?:boolean;optionToken?:unknown;releaseRevision?:unknown;selectedTier?:unknown}|null;
 if(body&&Object.hasOwn(body,"optionToken")){
  try{
   const row=await optionByToken(url,key,body.optionToken);
   if(!row)return reply({error:"Proposta não encontrada ou link desativado."},404);
   const {plan,release}=await activeOptionView(url,key,row);
   const next=decideOptionPublicLink(row,plan,release,body,new Date().toISOString());
   await activeOptionView(url,key,next.record);
   const saved=next.changed?await saveOptionLink(url,key,row,next.record):next.record;
   return reply({saved:true,offer:(await activeOptionView(url,key,saved)).view});
  }catch(error){return reply({error:error instanceof Error?error.message:"Resposta não confirmada. Atualize a proposta."},409);}
 }
 if(!body||typeof body.token!=="string"||typeof body.version!=="string"||body.confirmed!==true)return reply({error:"Confirme a versão apresentada do orçamento."},422);
 try{
  const row=await byToken(url,key,body.token);if(!row)return reply({error:"Orçamento não encontrado ou link desativado."},404);
  await companyIdentity(row.payload.companyId);
  if(row.payload.decision){
   const d=row.payload.decision;
   if(d.openWorkOrder!==true||d.decision!=="Aprovado"||body.decision!=="Aprovado"||body.authorizeWorkOrder!==true||d.version!==body.version||d.name!==String(body.name||"").replace(/\s+/g," ").trim())return reply({error:"A resposta desta proposta já foi registrada."},409);
   const converted=await tryPublicQuoteConversion(row.payload);
   return reply({saved:true,budget:{...publicView(row.payload),...(converted.status==="opened"?{workOrderOpened:true}:{})},conversion:converted.status});
  }
  const record=await liveBudget(row.payload.companyId,row.payload.budgetId);
  checkBudgetSnapshot(row.payload,record,body.version);
  const next=decideBudget(row.payload,body,brazilDay(),new Date().toISOString());
  const result=await save(url,key,row.id,row.payload,next);
  if(!result.ok)return reply({error:"A resposta não foi confirmada. Atualize o orçamento antes de repetir."},result.conflict?409:503);
  const converted=next.decision?.openWorkOrder===true?await tryPublicQuoteConversion(next):{status:"manual" as const};
  return reply({saved:true,budget:{...publicView(next),...(converted.status==="opened"?{workOrderOpened:true}:{})},conversion:converted.status});
 }catch(error){return reply({error:error instanceof Error?error.message:"Resposta inválida."},409);}
}
