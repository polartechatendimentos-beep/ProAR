import {NextRequest,NextResponse} from "next/server";
import {GET as getState,PUT as putState} from "../../state/route";
import {chatAccess,listFullVisibleChats,readChat,changeChat} from "../../../../lib/chatdesk-store";
import {canReadChat} from "../../../../lib/chatdesk-local";
import {canWriteCrmChat,prepareCrmContactSource,parseCrmAction,prepareCrmAction,crmItemsForChat,confirmedCrmAction,CrmError,type CrmCapabilities} from "../../../../lib/chatdesk-crm";
import {hasPermission} from "../../../../lib/permissions";
import {crmConversationOrigin} from "@/lib/proar-crm-evidence";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {evolutionConnection,assertActiveWhatsAppCompany} from "../../../../lib/evolution-tenant";
import {stateSaveOutcome,type ConfirmedState} from "../../../../lib/state-save-confirmation";

import {sellerCommercialReport} from "@/lib/seller-commercial-report";
import {agendaToday,validAgendaDate} from "@/lib/agenda-calendar";
import {crmReceiptAttribution} from "@/lib/crm-receipt-attribution";
import {crmConversionReport} from "@/lib/chatdesk-crm-report";
import {additionalCrmReview} from "@/lib/chatdesk-crm-channel-review";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel,additionalWhatsAppChannels} from "@/lib/whatsapp-channel-identity";
import {scanUnifiedChannel,unifiedMaxPages} from "@/lib/chatdesk-unified-scan";
import type {CrmScanInfo,UnifiedCrmRow} from "@/lib/chatdesk-crm-unified";
import {scanCrmPipeline} from "@/lib/chatdesk-crm-pipeline-summary";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
type Access=NonNullable<ReturnType<typeof chatAccess>>;
function capabilities(access:Access):CrmCapabilities{
 const can=access.actor.admin||access.actor.canWrite;
 const draft=can&&hasPermission(access.session,"clientes.visualizar")&&hasPermission(access.session,"comercial.editar");
 const role=String(access.session.role||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 return {draft,source:draft,financeEvidence:hasPermission(access.session,"financeiro.visualizar"),fiscalEvidence:hasPermission(access.session,"fiscal.consultar"),convert:draft&&hasPermission(access.session,"os.visualizar")&&hasPermission(access.session,"os.editar")&&!/^(tecnico|prestador)/i.test(role)};
}
function expectedStateCompany(access:Access){
 // Identical alias resolution to the authenticated canonical /api/state route.
 const slug=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
 const canonical=String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal";
 return String(access.session.companySlug||"").trim().toLowerCase()===slug?canonical:access.companyId;
}
async function operationalState(request:NextRequest,access:Access):Promise<ConfirmedState>{
 const response=await getState(request);
 if(!response.ok)throw new CrmError("Base operacional indisponível.",503);
 const body=await response.json(), state=body.state as ConfirmedState|null;
 const expected=expectedStateCompany(access);
 if(body.canonicalCompanyId!==expected||(state?._companyId&&state._companyId!==expected))throw new CrmError("Base operacional de outra empresa.",403);
 if(!state||!Number.isSafeInteger(state._revision)||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)
 ||!state.moduleRecords||typeof state.moduleRecords!=="object"||Array.isArray(state.moduleRecords))throw new CrmError("Base operacional ainda não disponível. Atualize o ERP.",503);
 return state;
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Entre com um usuário autorizado da empresa."},403);
 try{
  if(request.nextUrl.searchParams.get("report")==="seller"){
   if(!access.actor.admin||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"comercial.editar")||!hasPermission(access.session,"os.visualizar")||!hasPermission(access.session,"financeiro.visualizar"))return reply({error:"Indicadores restritos à administração com acesso financeiro."},403);
   const today=agendaToday(),month=request.nextUrl.searchParams.get("month")||today.slice(0,7);
   if(!/^\d{4}-\d{2}$/.test(month)||!validAgendaDate(month+"-01")||month>today.slice(0,7))return reply({error:"Mês inválido."},400);
   await assertActiveWhatsAppCompany(access.companyId);
   const state=await operationalState(request,access);
   return reply({companyId:access.companyId,revision:state._revision,checkedAt:new Date().toISOString(),report:sellerCommercialReport(state,month,today)});
  }
  if(request.nextUrl.searchParams.get("report")==="conversion"){
   if(!access.actor.admin)return reply({error:"Relatório restrito à administração."},403);
   await assertActiveWhatsAppCompany(access.companyId);
   const state=await operationalState(request,access);
   const now=new Date();
   const financeAllowed=["financeiro.visualizar","clientes.visualizar","os.visualizar","comercial.editar"].every(p=>hasPermission(access.session,p as Parameters<typeof hasPermission>[1]));
   return reply({companyId:access.companyId,revision:state._revision,checkedAt:now.toISOString(),report:crmConversionReport(state),...(financeAllowed?{receiptAttribution:crmReceiptAttribution(state,now)}:{})});
  }
  if(request.nextUrl.searchParams.get("report")==="unified"){
   if(!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar"))return reply({error:"Sem permissão para consultar clientes e OS."},403);
   const depth=Number(request.nextUrl.searchParams.get("depth")||2);
   if(!Number.isSafeInteger(depth)||depth<1||depth>unifiedMaxPages)return reply({error:"Extensão da consulta inválida."},400);
   await assertActiveWhatsAppCompany(access.companyId);
   const [state,connection]=await Promise.all([operationalState(request,access),evolutionConnection(access.companyId).then(value=>({value,failed:false})).catch(()=>({value:null,failed:true}))]);
   const scopes=["principal",...additionalWhatsAppChannels] as const;
   const candidates=await Promise.all(scopes.map(async channel=>{
    try{
     const config=channel==="principal"?connection.value?.config:extraEvolutionConfig(access.companyId,channel);
     if(!config)return {channel,state:channel==="principal"&&connection.failed?"unavailable" as const:"unconfigured" as const,origin:null};
     const origin=await verifiedWhatsAppOrigin(config,channel);return {channel,state:origin.accountNumber?"complete" as const:"unavailable" as const,origin};}
    catch{return {channel,state:"unavailable" as const,origin:null};}
   }));
   const now=new Date(),caps=capabilities(access);
   const scans=await Promise.all(candidates.map(async candidate=>{
    const {channel,origin}=candidate;
    const info:CrmScanInfo={channel,state:candidate.state,visibleChats:0,reviewCount:0};
    const rows:UnifiedCrmRow[]=[];
    if(!origin?.accountNumber)return {info,rows};
    info.accountNumber=origin.accountNumber;
    if(candidates.filter(c=>c.origin?.accountNumber===origin.accountNumber).length!==1){info.state="conflict";return {info,rows};}
    const snapshot=await scanUnifiedChannel(async offset=>{
     const page=await listFullVisibleChats(access.companyId,access.actor,offset,50,channel==="principal"?undefined:channel);
     return {companyId:access.companyId,channel,...page};
    },access.companyId,channel,depth);
    info.visibleChats=snapshot.items.length;
    info.state=snapshot.failed&&!snapshot.pages?"unavailable":snapshot.hasMore||snapshot.failed||snapshot.unstable?"partial":"complete";
    for(const chat of snapshot.items){
     if(!canReadChat(access.actor,chat))continue;
     if(!crmConversationOrigin(chat,origin)){info.reviewCount++;continue;}
     for(const entry of crmItemsForChat(state,chat,{draft:false,convert:false,source:false,originVerified:true,financeEvidence:caps.financeEvidence,fiscalEvidence:caps.fiscalEvidence},now)){
      const {key,phone,customerId,customerName,service,stage,source,value,budgetId,orderId,evidenceStage,nextAction,originVerified,followUpOverdue,staffQuoteReview}=entry;
      rows.push({key,phone,customerId,customerName,service,stage,source,value,budgetId,orderId,evidenceStage,nextAction,originVerified,followUpOverdue,staffQuoteReview,channel,accountNumber:origin.accountNumber});
     }
    }
    return {info,rows};
   }));
   return reply({companyId:access.companyId,checkedAt:now.toISOString(),depth,channels:scans.map(s=>s.info),items:scans.flatMap(s=>s.rows)});
  }
  if(request.nextUrl.searchParams.get("report")==="additional"){
   if(!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar"))return reply({error:"Sem permissão para consultar clientes e OS."},403);
   const params=request.nextUrl.searchParams,selected=params.get("channel"),account=params.get("account"),offset=Number(params.get("offset")||0);
   if(!selected||!["2","3","4"].includes(selected)||!account||!/^[1-9]\d{9,14}$/.test(account)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply({error:"Número ou página inválida."},400);
   const channel=additionalChannel(selected);
   await assertActiveWhatsAppCompany(access.companyId);
   const principal=(await evolutionConnection(access.companyId))?.config;
   const origins=await Promise.all((["principal",...additionalWhatsAppChannels] as const).map(async id=>{
    const config=id==="principal"?principal:extraEvolutionConfig(access.companyId,id);
    return config?verifiedWhatsAppOrigin(config,id):null;
   }));
   const origin=origins.find(o=>o?.channel===channel);
   if(!origin||origin.accountNumber!==account||origins.filter(o=>o?.accountNumber===account).length!==1)return reply({error:"Número não confirmado ou em conflito. Atualize as conexões."},409);
   const [state,page]=await Promise.all([operationalState(request,access),listFullVisibleChats(access.companyId,access.actor,offset,20,channel)]);
   const review=additionalCrmReview(state,page.items,access.companyId,access.actor,origin,new Date(),capabilities(access));
   return reply({companyId:access.companyId,scope:{channel,accountNumber:account},stateRevision:state._revision,...review,hasMore:page.hasMore,nextOffset:page.nextOffset});
  }
  if(request.nextUrl.searchParams.get("report")==="pipeline"){
   const search=(request.nextUrl.searchParams.get("search")||"").trim().slice(0,120),source=request.nextUrl.searchParams.get("source")||"Todas";
   if(!["Todas","Não informada","WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"].includes(source))return reply({error:"Origem inválida."},400);
   await assertActiveWhatsAppCompany(access.companyId);
   const [state,live]=await Promise.all([operationalState(request,access),evolutionConnection(access.companyId).then(connection=>connection?verifiedWhatsAppOrigin(connection.config,"principal"):null)]);
   const caps=capabilities(access),now=new Date();
   const summary=await scanCrmPipeline((offset,size)=>listFullVisibleChats(access.companyId,access.actor,offset,size),
    chat=>chat.companyId===access.companyId&&chat.channelId===undefined&&canReadChat(access.actor,chat)?crmItemsForChat(state,chat,{...(canWriteCrmChat(access.actor,chat)?caps:{draft:false,convert:false,source:false}),originVerified:Boolean(crmConversationOrigin(chat,live))},now):[],
    {search,source,recoveryOnly:request.nextUrl.searchParams.get("recovery")==="1"});
   return reply({companyId:access.companyId,checkedAt:now.toISOString(),scope:{channel:"principal",accountNumber:live?.accountNumber||null},summary});
  }
  const offset=Number(request.nextUrl.searchParams.get("offset")||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100_000)return reply({error:"Página inválida."},400);
  await assertActiveWhatsAppCompany(access.companyId);
  const [state,page,live]=await Promise.all([operationalState(request,access),listFullVisibleChats(access.companyId,access.actor,offset,20),evolutionConnection(access.companyId).then(connection=>connection?verifiedWhatsAppOrigin(connection.config,"principal"):null)]);
  // Full rows stay server-only; the API returns only the bounded CRM projection.
  const caps=capabilities(access);
  const items=page.items.flatMap(chat=>chat&&canReadChat(access.actor,chat)
   ?crmItemsForChat(state,chat,{...(canWriteCrmChat(access.actor,chat)?caps:{draft:false,convert:false,source:false}),originVerified:Boolean(crmConversationOrigin(chat,live))}):[]);
  return reply({items,reportAllowed:access.actor.admin,capabilities:caps,companyId:access.companyId,hasMore:page.hasMore,nextOffset:page.nextOffset});
 }catch(error){return error instanceof CrmError?reply({error:error.message},error.status):reply({error:"Não foi possível carregar a fila comercial."},503);}
}

export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Entre com um usuário autorizado da empresa."},403);
 try{
  if(Number(request.headers.get("content-length")||0)>2048)return reply({error:"Solicitação muito grande."},413);
  const raw=await request.text();
  if(raw.length>2048)return reply({error:"Solicitação muito grande."},413);
  let body:unknown;
  try{body=JSON.parse(raw);}catch{return reply({error:"Solicitação inválida."},400);}
  const action=parseCrmAction(body),caps=capabilities(access);
  if(!caps[action.action])return reply({error:"Seu perfil não permite esta ação no ERP."},403);
  await assertActiveWhatsAppCompany(access.companyId);
  const chat=await readChat(access.companyId,action.phone);
  if(!chat||!canReadChat(access.actor,chat))return reply({error:"Conversa indisponível."},404);
  if(!canWriteCrmChat(access.actor,chat))return reply({error:"Sem permissão de alteração nesta conversa."},403);
  const connection=await evolutionConnection(access.companyId),live=connection?await verifiedWhatsAppOrigin(connection.config,"principal"):null;
  if(!crmConversationOrigin(chat,live))return reply({error:"Origem física da conversa não comprovada."},409);
  if(action.action==="source"){
   const changed=await changeChat(access.companyId,action.phone,previous=>{
    if(!previous||!crmConversationOrigin(previous,live))return null;
    return prepareCrmContactSource(previous,access.actor,action.source,chat.revision);
   });
   if(!changed.chat||changed.chat.source!==action.source||!canWriteCrmChat(access.actor,changed.chat)||!crmConversationOrigin(changed.chat,live))return reply({error:"Origem não confirmada. Atualize a conversa."},409);
   return reply({saved:true,source:changed.chat.source});
  }
  const state=await operationalState(request,access);
  const prepared=prepareCrmAction(state,chat,action);
  const success=(replay:boolean)=>reply({saved:true,replay,recordId:prepared.orderId||prepared.budgetId,budgetId:prepared.budgetId,orderId:prepared.orderId,
   message:replay?"Este registro já foi salvo no ProAR.":prepared.orderId?"OS aberta sem horário ou técnico reservado.":"Rascunho criado sem preço e sem envio ao cliente."});
  if(prepared.replay)return success(true);
  const current=await readChat(access.companyId,action.phone),currentConnection=await evolutionConnection(access.companyId),currentOrigin=currentConnection?await verifiedWhatsAppOrigin(currentConnection.config,"principal"):null;
  if(!current||current.revision!==chat.revision||!canWriteCrmChat(access.actor,current)||!crmConversationOrigin(current,currentOrigin))return reply({error:"Conversa ou conta mudou. Atualize o CRM."},409);
  const headers=new Headers(request.headers);
  headers.set("content-type","application/json");
  headers.delete("content-length");
  const saved=await putState(new NextRequest(new URL("/api/state",request.url),{method:"PUT",headers,body:JSON.stringify({...prepared.next,_baseRevision:state._revision})}));
  const response=await saved.json().catch(()=>null);
  const confirmed=stateSaveOutcome(saved.status,response,state._revision);
  if(!confirmed.confirmed){
   // An overlapping request may have won the same ERP revision. Confirm only the already persisted linkage; never blindly retry a write.
   if(confirmed.conflict){
    const latest=await operationalState(request,access);
    const landed=prepareCrmAction(latest,chat,action);
    if(landed.replay){prepared.budgetId=landed.budgetId;prepared.orderId=landed.orderId;return success(true);}
   }
   return reply({error:confirmed.error},saved.ok?409:saved.status);
  }
  if(!confirmedCrmAction(confirmed.state,prepared,chat))return reply({error:"O banco não confirmou o vínculo. Consulte o ERP antes de repetir."},409);
  return success(false);
 }catch(error){return error instanceof CrmError?reply({error:error.message},error.status):reply({error:"Não foi possível confirmar a gravação no ERP. Confira a fila antes de repetir."},503);}
}
