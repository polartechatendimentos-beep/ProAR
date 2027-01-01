import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {parseCrmAction,prepareCrmAction,crmItemsForChat,confirmedCrmAction,canWriteCrmChat,CrmError} from "../lib/chatdesk-crm.ts";
import {grantMarketingConsent} from "../lib/chatdesk-marketing-consent.ts";
import {scanCrmPipeline} from "../lib/chatdesk-crm-pipeline-summary.ts";
import {crmConversationOrigin} from "../lib/proar-crm-evidence.ts";
import {canReadChat} from "../lib/chatdesk-local.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {stateSaveOutcome} from "../lib/state-save-confirmation.ts";
const phone="5517999991234",stamp=new Date("2026-12-01T16:00Z"),caps={draft:true,convert:true};
const origin={channel:"principal",instance:"fixture",accountNumber:"551721222806"};
const incoming=(id,text,at="2026-12-01T15:00Z")=>({id,text,direction:"in",at,origin});
const chat={companyId:"empresa-sintetica",phone,name:"Nome no WhatsApp",sector:"Comercial",stage:"Novo contato",assignee:"",revision:2,botPaused:true,optOut:false,requests:[],updatedAt:stamp.toISOString(),messages:[incoming("intro","Oi"),incoming("demand","Orçamento para instalar um ar") ]};
const customer={id:"CLI-1",name:"Cliente QA",status:"Ativo",phone:"(17) 99999-1234"};
const clean=()=>({customers:[customer],serviceOrders:[],moduleRecords:{},_revision:3,_companyId:chat.companyId});
const draft=(state=clean(),conversation=chat)=>prepareCrmAction(state,conversation,{action:"draft",phone,key:crmItemsForChat(state,conversation,caps,stamp)[0].key},stamp);
const approve=(created,extra={})=>({...created.next,moduleRecords:{...created.next.moduleRecords,Orçamentos:created.next.moduleRecords.Orçamentos.map(quote=>({...quote,status:"Aprovado",endDate:"2099-12-31",value:150,purchaseItems:[{id:"SRV-1",description:"Instalação",kind:"Serviço",quantity:1}],...extra}))}});
const convert=(state,created)=>prepareCrmAction(state,chat,{action:"convert",phone,budgetId:created.budgetId},stamp);
test("only a real service demand with one existing matched customer makes one unpriced draft",()=>{
 const base=clean(), item=crmItemsForChat(base,chat,caps,stamp)[0], prepared=draft(base);
 assert.equal(item.stage,"qualified");assert.equal(item.customerId,customer.id);assert.equal(item.canDraft,true);
 const saved=prepareOperationalState(base,prepared.next,{username:"qa",can:()=>true},stamp.toISOString());
 assert.ok(confirmedCrmAction(saved,prepared,chat));
 const quote=saved.moduleRecords.Orçamentos[0];
 assert.equal(quote.status,"Em elaboração");assert.equal(quote.value,undefined);assert.deepEqual(quote.purchaseItems,[]);
 assert.equal(prepareCrmAction(saved,{...chat,messages:[...chat.messages,incoming("more","Rua das Flores")]},{action:"draft",phone,key:item.key},stamp).replay,true);
 assert.equal(crmItemsForChat(base,{...chat,messages:[incoming("hi","Oi")]},caps,stamp)[0].stage,"contact");
 const ambiguous={...base,customers:[customer,{...customer,id:"CLI-2"}]};
 assert.equal(crmItemsForChat(ambiguous,chat,caps,stamp)[0].canDraft,false);
 assert.throws(()=>draft(ambiguous),/único cadastro/);
});
test("conversion requires explicit customer acceptance, validity, alçada and same CRM contact; no date or system money movement",()=>{
 const created=draft();
 for(const fields of [{status:"Enviado",approvalStatus:"Aprovado"},{endDate:"2026-11-30"},{approvalRequired:true,approvalStatus:"Pendente"},{status:"Cancelado"},{purchaseItems:[]}])assert.throws(()=>convert(approve(created,fields),created));
 const eligible=approve(created);
 assert.throws(()=>prepareCrmAction(eligible,{...chat,companyId:"outra"},{action:"convert",phone,budgetId:created.budgetId},stamp),/não vinculado/);
 const first=convert(eligible,created);
 const saved=prepareOperationalState(eligible,first.next,{username:"qa",can:()=>true},stamp.toISOString());
 assert.equal(saved.moduleRecords.Orçamentos[0].status,"Convertido em OS");
 const order=saved.serviceOrders[0];
 assert.ok(confirmedCrmAction(saved,first,chat));assert.equal(order.status,"Aberta");assert.equal(order.sourceBudgetId,created.budgetId);
 assert.equal(order.tech,"");assert.equal(order.time,"");assert.equal(order.date,"");assert.ok(!saved.moduleRecords["Central Fiscal"]?.length);
 assert.ok(!saved.moduleRecords.Financeiro?.length);
 assert.equal(convert(saved,created).replay,true);
 assert.equal(crmItemsForChat(saved,chat,caps,stamp)[0].orderStatus,"Aberta");
 assert.throws(()=>convert({...eligible,moduleRecords:{...eligible.moduleRecords,Vendas:[{id:"VEN-1",sourceBudgetId:created.budgetId}]}},created),/já foi convertido/);
});
test("same contact creates an additional lead only by selecting a new explicit request after the previous quote ended",()=>{
 const created=draft(),state=approve(created,{status:"Cancelado"});
 const another={...chat,messages:[...chat.messages,incoming("second","Novo orçamento para higienização","2026-12-01T17:00Z")]};
 const [old,current]=crmItemsForChat(state,another,caps,stamp);
 assert.equal(old.stage,"closed");assert.equal(current.service,"Higienização");
 assert.equal(prepareCrmAction(state,another,{action:"draft",phone},stamp).budgetId,created.budgetId);
 const next=prepareCrmAction(state,another,{action:"draft",phone,key:current.key},stamp);
 assert.notEqual(next.budgetId,created.budgetId);
 assert.equal(next.next.moduleRecords.Orçamentos.length,2);
});
test("CRM route denies forged origins or missing ERP/chat rights and reconciles concurrent same-lead requests through /api/state",async()=>{
 const file=new URL("../app/api/atendimento/crm/route.ts",import.meta.url);
 const source=stripTypeScriptTypes(await readFile(file,"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const actor={username:"qa",admin:false,canWrite:true,sectors:["Comercial"],writeSectors:["Comercial"]};
 let access={companyId:chat.companyId,actor,session:{role:"Atendente",username:"qa",companyId:chat.companyId}},activeChat=chat,state=clean(),writes=0;
 let pending=0,release;const barrier=new Promise(resolve=>{release=resolve;});
 const deps={NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},chatAccess:()=>access,canWriteCrmChat,parseCrmAction,prepareCrmAction,crmItemsForChat,confirmedCrmAction,CrmError,canReadChat,stateSaveOutcome,scanCrmPipeline,
  hasPermission:()=>true,assertActiveWhatsAppCompany:async()=>{},crmConversationOrigin,evolutionConnection:async()=>({config:{instance:"fixture"}}),verifiedWhatsAppOrigin:async()=>origin,readChat:async()=>activeChat,listFullVisibleChats:async()=>({items:[chat],hasMore:true,nextOffset:20}),
  getState:async()=>Response.json({state,canonicalCompanyId:chat.companyId}),
  putState:async request=>{
    const input=await request.json();writes++;
    if(++pending<=2){if(pending===2)release();await barrier;}
    if(input._baseRevision!==state._revision)return Response.json({conflict:true},{status:409});
    state={...input,_revision:state._revision+1};return Response.json({saved:true,state});
  },
 };
 const route=runInNewContext(source+"\n({GET,POST})",deps);
 const request=(body,origin="https://proar.test")=>({headers:new Headers({origin,"sec-fetch-site":"same-origin","X-Proar-Company-ID":chat.companyId}),url:"https://proar.test/api/atendimento/crm",nextUrl:new URL("https://proar.test/api/atendimento/crm"),text:async()=>JSON.stringify(body)});
 const listing=await (await route.GET(request(null))).json();
 assert.equal(listing.companyId,chat.companyId);assert.equal(listing.hasMore,true);assert.equal(listing.items[0].stage,"qualified");
 const reportRequest=request(null);reportRequest.nextUrl.searchParams.set("report","pipeline");
 const reportResponse=await route.GET(reportRequest);assert.equal(reportResponse.status,200);const report=await reportResponse.json();
 assert.equal(report.scope.accountNumber,origin.accountNumber);assert.equal(report.summary.total,1);assert.equal(report.summary.complete,false);
 assert.equal(report.items,undefined);
 const forged=request(null);forged.nextUrl.searchParams.set("report","pipeline");forged.headers.set("X-Proar-Company-ID","outra-empresa");
 assert.equal((await route.GET(forged)).status,403);
 const action={action:"draft",phone,key:listing.items[0].key};
 assert.equal((await route.POST(request(action,"https://other.test"))).status,403);
 activeChat={...chat,assignee:"outro"};assert.equal((await route.POST(request(action))).status,403);
 activeChat=chat;
 const replies=await Promise.all([route.POST(request(action)),route.POST(request(action))]);
 const result=await Promise.all(replies.map(r=>r.json()));
 assert.equal(writes,2);assert.equal(state.moduleRecords.Orçamentos.length,1);
 assert.ok(result.every(r=>r.saved&&r.budgetId===state.moduleRecords.Orçamentos[0].id));
 assert.deepEqual(result.map(r=>r.replay).sort(),[false,true]);
});

test("commercial follow-up requires delivered quote, consent, active assistant, due cadence and no new inbound",()=>{const created=draft(),state=approve(created,{status:"Enviado",updatedAt:"2026-11-20T12:00:00Z"});
 assert.equal(crmItemsForChat(state,chat,caps,stamp)[0].followUpOverdue,false);
 const later=new Date(stamp.getTime()+3*3600000),consented=grantMarketingConsent({...chat,botPaused:false,messages:[...chat.messages,incoming("grant","Aceito receber ofertas e promoções pelo WhatsApp")]},"grant","qa",stamp.toISOString()),conversation={...consented,messages:[...consented.messages,{id:"sent",direction:"out",text:"Segue orçamento "+created.budgetId,at:stamp.toISOString(),origin,status:"accepted",deliveryStatus:"delivered",providerMessageId:"fixture"}]};
 assert.equal(crmItemsForChat(state,conversation,caps,later)[0].followUpOverdue,true);
 assert.equal(crmItemsForChat(state,{...conversation,botPaused:true},caps,later)[0].followUpOverdue,false);
 assert.equal(crmItemsForChat(state,{...conversation,optOut:true},caps,later)[0].followUpOverdue,false);
 assert.equal(crmItemsForChat(state,{...conversation,messages:[...conversation.messages,incoming("reply","Obrigado",later.toISOString())]},caps,later)[0].followUpOverdue,false);
});

test("unverified or mixed WhatsApp origin never creates or converts a CRM opportunity",()=>{
 const legacy={...chat,messages:chat.messages.map(({origin,...m})=>m)},mixed={...chat,messages:[...chat.messages,{...incoming("other","Orçamento para higienização"),origin:{...origin,accountNumber:"5517999990000"}}]};
 for(const c of [legacy,mixed]){assert.equal(crmItemsForChat(clean(),c,caps,stamp)[0].originVerified,false);assert.throws(()=>draft(clean(),c),/Origem física/);}
 const created=draft(),s=approve(created);
 const other={...chat,messages:chat.messages.map(m=>({...m,origin:{...origin,accountNumber:"5517999990000"}}))};
 assert.throws(()=>prepareCrmAction(s,other,{action:"convert",phone,budgetId:created.budgetId},stamp),/não vinculado/);
});

test("projeção de retorno 48h exige orçamento registrado válido e exclui conversão e recusa sem enviar",()=>{
 const created=draft(),state=approve(created,{status:"Enviado",value:150,purchaseItems:[{id:"SRV-1",description:"Instalação",kind:"Serviço",quantity:1,unitValue:150}]});
 const later=new Date(stamp.getTime()+48*3600000);
 const consented=grantMarketingConsent({...chat,messages:[...chat.messages,incoming("grant","Aceito receber ofertas e promoções pelo WhatsApp")]},"grant","qa",stamp.toISOString());
 const human={...consented,assignee:"operador",botPaused:true,messages:[...consented.messages,{id:"sent",direction:"out",text:"Segue orçamento "+created.budgetId,at:stamp.toISOString(),origin,status:"accepted",deliveryStatus:"delivered",providerMessageId:"fixture"}]};
 const row=crmItemsForChat(state,human,caps,later)[0];
 assert.equal(row.staffQuoteReview.review,"link-and-consent");
 assert.match(row.nextAction,/confira aceite no link/);assert.equal(row.followUpOverdue,false);
 assert.equal(crmItemsForChat({...state,serviceOrders:[{id:"OS-X",sourceBudgetId:created.budgetId,customerId:customer.id}]},human,caps,later)[0].staffQuoteReview,undefined);
 assert.equal(crmItemsForChat(approve(created,{status:"Enviado",value:0,purchaseItems:[]}),human,caps,later)[0].staffQuoteReview,undefined);
});

test("snapshot of declared acquisition survives contact source changes and both conversion routes",()=>{
 const actor={username:"qa",can:()=>true};
 for(const source of ["Instagram","Indicação",undefined,"desconhecida"]){
  const conversation={...chat,source},base=clean(),created=draft(base,conversation);
  const saved=prepareOperationalState(base,created.next,actor,stamp.toISOString());
  const expected=source==="Instagram"||source==="Indicação"?source:"Não informada";
  assert.equal(saved.moduleRecords.Orçamentos[0].crmAcquisitionSource,expected);
  const eligible=approve({...created,next:saved});
  const changed={...conversation,source:"Facebook"};
  assert.equal(crmItemsForChat(eligible,changed,caps,stamp)[0].acquisitionSource,expected);
  const prepared=prepareCrmAction(eligible,changed,{action:"convert",phone,budgetId:created.budgetId},stamp);
  const after=prepareOperationalState(eligible,prepared.next,actor,stamp.toISOString());
  assert.equal(after.serviceOrders[0].crmAcquisitionSource,expected);
  // Existing ERP sale conversion inherits the source server-side without guessing.
  const sale={id:"VEN-1",sourceBudgetId:created.budgetId,customerId:customer.id,name:"Pedido",status:"Pedido confirmado",value:150};
  const saleState={...eligible,moduleRecords:{...eligible.moduleRecords,Orçamentos:eligible.moduleRecords.Orçamentos.map(q=>({...q,status:"Convertido em venda"})),Vendas:[sale]}};
  assert.equal(prepareOperationalState(eligible,saleState,actor,stamp.toISOString()).moduleRecords.Vendas[0].crmAcquisitionSource,expected);
  const overwritten=structuredClone(after);overwritten.moduleRecords.Orçamentos[0].crmAcquisitionSource="Facebook";
  assert.throws(()=>prepareOperationalState(after,overwritten,actor,stamp.toISOString()),/origem comercial histórica/i);
  const mismatched=structuredClone(prepared.next);mismatched.serviceOrders[0].crmAcquisitionSource="Site";
  assert.throws(()=>prepareOperationalState(eligible,mismatched,actor,stamp.toISOString()),/origem comercial deve corresponder/i);
 }
});
