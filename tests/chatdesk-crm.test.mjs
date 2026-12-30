import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {parseCrmAction,prepareCrmAction,crmItemsForChat,createCrmProjection,confirmedCrmAction,canWriteCrmChat,CrmError} from "../lib/chatdesk-crm.ts";
import {grantMarketingConsent} from "../lib/chatdesk-marketing-consent.ts";
import {boundedCrmSearch,scanCrmPipeline} from "../lib/chatdesk-crm-pipeline-summary.ts";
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
 let pending=0,release,queueReads=[];const barrier=new Promise(resolve=>{release=resolve;});
 const deps={NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},chatAccess:()=>access,canWriteCrmChat,parseCrmAction,prepareCrmAction,crmItemsForChat,createCrmProjection,confirmedCrmAction,CrmError,canReadChat,stateSaveOutcome,scanCrmPipeline,boundedCrmSearch,
  hasPermission:()=>true,assertActiveWhatsAppCompany:async()=>{},crmConversationOrigin,evolutionConnection:async()=>({config:{instance:"fixture"}}),verifiedWhatsAppOrigin:async()=>origin,readChat:async()=>activeChat,listFullVisibleChats:async(_company,_actor,offset,size)=>{queueReads.push([offset,size]);return {items:[chat],hasMore:true,nextOffset:size}},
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
 assert.equal(report.items,undefined);assert.deepEqual(queueReads,[[0,20],[0,100]],"CRM usa uma consulta limitada aos 100 primeiros registros para indicadores");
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

test("request-local CRM indexes preserve duplicate handling, source evidence, permissions and exact projection",()=>{
 const created=draft(),eligible=approve(created),converted=convert(eligible,created).next;
 const base={...converted,serviceOrders:[{id:"OS-PMOC-FIXTURE",customerId:customer.id,date:"2026-11-30",service:"PMOC",status:"Concluída",pmoc:{reviewDate:"2027-01-05"}},...converted.serviceOrders]};
 const quote=base.moduleRecords.Orçamentos[0],order=base.serviceOrders[1];
 const states=[clean(),eligible,base,{...base,customers:[customer,{...customer,id:"CLI-2",phone:customer.phone}]},{...base,customers:[customer,{...customer,phone:"5517999997777"}]},
  {...base,moduleRecords:{...base.moduleRecords,Orçamentos:[quote,{...quote}]}},{...base,serviceOrders:[...base.serviceOrders,{...order,id:"OS-OTHER"}]},
  {...base,serviceOrders:[...base.serviceOrders,{...base.serviceOrders[0],customerId:"CLI-OTHER"}]},
  {...base,moduleRecords:{...base.moduleRecords,Vendas:[{sourceBudgetId:quote.id}]}}];
 const conversations=[chat,{...chat,orderId:"OS-PMOC-FIXTURE"},{...chat,optOut:true},{...chat,messages:[]},{...chat,phone:"5517999997777"},{...chat,messages:[...chat.messages,incoming("new","Novo orçamento de higienização","2026-12-01T17:00Z")]}];
 const permissions=[{...caps,financeEvidence:true,fiscalEvidence:true},{draft:false,convert:false,source:false},{...caps,originVerified:false}];
 for(const state of states){
  const snapshot=JSON.stringify(state),project=createCrmProjection(state,stamp);
  for(const conversation of conversations)for(const permission of permissions)assert.deepEqual(project(conversation,permission),crmItemsForChat(state,conversation,permission,stamp));
  assert.equal(JSON.stringify(state),snapshot,"projection must not mutate the ERP");
 }
});

test("indexed CRM reads scan the customer collection once rather than once per conversation",()=>{
 let idReads=0;
 const customers=Array.from({length:300},(_,i)=>({get id(){idReads++;return "CLI-QA-"+i},status:"Ativo",name:"Cliente "+i,phone:"5517999"+String(i).padStart(6,"0")}));
 const state={customers,serviceOrders:[],moduleRecords:{}};
 const conversations=customers.slice(0,50).map(c=>({...chat,phone:c.phone}));
 const projection=createCrmProjection(state,stamp);idReads=0;
 const indexed=conversations.map(c=>projection(c,caps));const indexedReads=idReads;
 idReads=0;
 const regular=conversations.map(c=>crmItemsForChat(state,c,caps,stamp));const regularReads=idReads;
 assert.deepEqual(indexed,regular);
 assert.ok(regularReads>indexedReads*10,"full scans must be eliminated after building the request-local index");
});
