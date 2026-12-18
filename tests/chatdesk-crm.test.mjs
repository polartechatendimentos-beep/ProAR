import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {chatBudgetPreviews} from "../lib/chatdesk-actions.ts";
import {budgetVersion} from "../lib/chatdesk-budget-version.ts";
import {completeAnsweredCrmFollowUp,parseCrmAction,prepareCrmAction,crmItemsForChat,confirmedCrmAction,canWriteCrmChat,CrmError} from "../lib/chatdesk-crm.ts";
import {crmConversionReport} from "../lib/chatdesk-crm-report.ts";
import {canReadChat} from "../lib/chatdesk-local.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {stateSaveOutcome} from "../lib/state-save-confirmation.ts";
const phone="5517999991234",stamp=new Date("2026-12-01T16:00Z"),caps={draft:true,convert:true};
const incoming=(id,text,at="2026-12-01T15:00Z")=>({id,text,direction:"in",at});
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
test("registra referência de empenho somente junto ao aceite e com permissão comercial",()=>{
 const created=draft();
 const base=approve(created,{status:"Em negociação"});
 const row=base.moduleRecords.Orçamentos[0];
 const save=(previous, record, can=()=>true)=>prepareOperationalState(previous,{
  ...previous,moduleRecords:{...previous.moduleRecords,Orçamentos:[record]},
 },{username:"qa",can},stamp.toISOString());
 const accepted={...row,status:"Aprovado",acceptanceAuthorization:"NE 2026/001"};
 const saved=save(base,accepted);
 assert.equal(saved.moduleRecords.Orçamentos[0].acceptanceAuthorization,"NE 2026/001");
 assert.deepEqual(saved.serviceOrders,[]);
 assert.throws(()=>save(base,accepted,()=>false));
 assert.throws(()=>save(base,{...accepted,status:"Em negociação"}),/junto ao aceite/);
 assert.throws(()=>save(base,{...accepted,acceptanceAuthorization:"x".repeat(121)}),/junto ao aceite/);
 assert.throws(()=>save(saved,{...accepted,acceptanceAuthorization:"NE 2026/002"}),/junto ao aceite/);
});
test("alternativa comercial salva um escopo independente com vínculo ao orçamento original do cliente",()=>{
 const created=draft();
 const original=approve(created).moduleRecords.Orçamentos[0];
 const base={...created.next,moduleRecords:{...created.next.moduleRecords,Orçamentos:[original]}};
 const alternative={id:"ORC-ALT",alternativeToBudgetId:original.id,customerId:customer.id,client:customer.name,
  status:"Em elaboração",value:80,purchaseItems:[{id:"SRV-2",description:"Higienização",kind:"Serviço",quantity:1,unitValue:80}]};
 const actor={username:"qa",can:()=>true};
 const save=(row)=>prepareOperationalState(base,{...base,moduleRecords:{...base.moduleRecords,Orçamentos:[original,row]}},actor,stamp.toISOString());
 const saved=save(alternative);
 assert.equal(saved.moduleRecords.Orçamentos[0].purchaseItems[0].description,"Instalação");
 assert.equal(chatBudgetPreviews(saved,phone).find(row=>row.id===alternative.id).alternativeToBudgetId,original.id);
 assert.throws(()=>save({...alternative,customerId:"OUTRO"}),/mesmo cliente/);
 assert.throws(()=>save({...alternative,alternativeToBudgetId:"ORC-FALTA"}),/mesmo cliente/);
 assert.throws(()=>prepareOperationalState(saved,{...saved,moduleRecords:{...saved.moduleRecords,Orçamentos:[alternative]}},actor,stamp.toISOString()),/preservar o histórico|proposta original/);
});
test("serviços opcionais ficam na proposta e não entram no total ou na conversão em OS",()=>{
 const created=draft();
 const required={id:"SRV-1",description:"Instalação",kind:"Serviço",quantity:1,unitValue:150};
 const optional={id:"SRV-2",description:"Higienização",kind:"Serviço",quantity:2,unitValue:80,optional:true};
 const state=approve(created,{purchaseItems:[required,optional]});
 const actor={username:"qa",can:()=>true};
 const saved=prepareOperationalState(created.next,state,actor,stamp.toISOString());
 assert.equal(chatBudgetPreviews(saved,phone)[0].scope[1].optional,true);
 const order=convert(saved,created).next.serviceOrders[0];
 assert.deepEqual(order.catalogItems.map(item=>item.id),["SRV-1"]);
 assert.equal(order.total,150);
 assert.throws(()=>prepareOperationalState(created.next,approve(created,{purchaseItems:[required,optional],value:310}),actor,stamp.toISOString()),/escopo principal/);
 assert.throws(()=>convert(approve(created,{purchaseItems:[optional]}),created),/serviço válido/);
});
test("same contact creates an additional lead only by selecting a new explicit request after the previous quote ended",()=>{
 const created=draft(),state=approve(created,{status:"Cancelado"});
 const another={...chat,messages:[...chat.messages,incoming("second","Novo orçamento para higienização","2026-12-01T17:00Z")]};
 const [old,current]=crmItemsForChat(state,another,caps,stamp);
 assert.equal(old.stage,"closed");assert.equal(current.service,"Higienização");assert.equal(current.demandKind,"additional");
 assert.equal(prepareCrmAction(state,another,{action:"draft",phone},stamp).budgetId,created.budgetId);
 const next=prepareCrmAction(state,another,{action:"draft",phone,key:current.key},stamp);
 assert.notEqual(next.budgetId,created.budgetId);
 assert.equal(next.next.moduleRecords.Orçamentos.length,2);
});
test("CRM route denies forged origins or missing ERP/chat rights and reconciles concurrent same-lead requests through /api/state",async()=>{
 const file=new URL("../app/api/atendimento/crm/route.ts",import.meta.url);
 const source=stripTypeScriptTypes(await readFile(file,"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const actor={username:"qa",admin:false,canWrite:true,sectors:["Comercial"],writeSectors:["Comercial"]};
 let access={companyId:chat.companyId,actor,session:{role:"Atendente",username:"qa",companyId:chat.companyId}},activeChat=chat,state=clean(),writes=0,commercialWrite=true;
 let pending=0,release;const barrier=new Promise(resolve=>{release=resolve;});
 const deps={NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},chatAccess:()=>access,canWriteCrmChat,parseCrmAction,prepareCrmAction,crmItemsForChat,confirmedCrmAction,crmConversionReport,CrmError,canReadChat,stateSaveOutcome,
  hasPermission:(_session,permission)=>permission!=="comercial.editar"||commercialWrite,assertActiveWhatsAppCompany:async()=>{},readChat:async()=>activeChat,listFullVisibleChats:async()=>({items:[chat],hasMore:true,nextOffset:20}),
  getState:async()=>Response.json({state,canonicalCompanyId:chat.companyId}),
  putState:async request=>{
    const input=await request.json();writes++;
    if(++pending<=2){if(pending===2)release();await barrier;}
    if(input._baseRevision!==state._revision)return Response.json({conflict:true},{status:409});
    state={...input,_revision:state._revision+1};return Response.json({saved:true,state});
  },
 };
 const route=runInNewContext(source+"\n({GET,POST})",deps);
 const request=(body,origin="https://proar.test")=>({headers:new Headers({origin,"sec-fetch-site":"same-origin"}),url:"https://proar.test/api/atendimento/crm",nextUrl:new URL("https://proar.test/api/atendimento/crm"),text:async()=>JSON.stringify(body)});
 const reportRequest={...request(null),nextUrl:new URL("https://proar.test/api/atendimento/crm?report=conversion")};
 assert.equal((await route.GET(reportRequest)).status,403);
 access={...access,actor:{...actor,admin:true}};
 assert.equal((await route.GET(reportRequest)).status,200);
 access={...access,actor};
 const listing=await (await route.GET(request(null))).json();
 assert.equal(listing.companyId,chat.companyId);assert.equal(listing.hasMore,true);assert.equal(listing.items[0].stage,"qualified");
 const action={action:"draft",phone,key:listing.items[0].key};
 assert.equal((await route.POST(request(action,"https://other.test"))).status,403);
 activeChat={...chat,assignee:"outro"};assert.equal((await route.POST(request(action))).status,403);
 activeChat=chat;
 const replies=await Promise.all([route.POST(request(action)),route.POST(request(action))]);
 const result=await Promise.all(replies.map(r=>r.json()));
 assert.equal(writes,2);assert.equal(state.moduleRecords.Orçamentos.length,1);
 assert.ok(result.every(r=>r.saved&&r.budgetId===state.moduleRecords.Orçamentos[0].id));
 assert.deepEqual(result.map(r=>r.replay).sort(),[false,true]);
 const now=Date.now(),sentAt=new Date(now-3*86400000).toISOString();
 state.moduleRecords.Orçamentos[0]={...state.moduleRecords.Orçamentos[0],status:"Enviado",value:2500,updatedAt:sentAt};
 const customerReply=incoming("unquoted","Aceitam cartão?",new Date(now-1000).toISOString());
 activeChat={...chat,messages:[...chat.messages,customerReply]};
 const commercialCard=crmItemsForChat(state,activeChat,caps)[0];
 const review={action:"reviewReply",phone,key:commercialCard.key,budgetId:commercialCard.budgetId,
  version:commercialCard.proposalReview.version,messageId:customerReply.id,kind:"proposal"};
 commercialWrite=false;
 assert.equal((await route.POST(request(review))).status,403);
 commercialWrite=true;
 activeChat={...activeChat,assignee:"outro"};
 assert.equal((await route.POST(request(review))).status,403);
 activeChat={...activeChat,assignee:actor.username};
 assert.equal((await route.POST(request(review))).status,200);
 assert.equal(writes,3);
 assert.equal(crmItemsForChat(state,activeChat,caps)[0].proposalResponseAt,customerReply.at);

});


test("CRM deadlines follow the current São Paulo week and keep commercial ownership separate from chat assignment",()=>{
 const created=draft();
 const now=new Date("2026-12-10T15:00:00Z");
 const sent=(endDate,seller)=>crmItemsForChat(approve(created,{status:"Enviado",endDate,seller}),{...chat,assignee:"recepcao"},caps,now)[0];
 const sunday=sent("2026-12-13"," Ana ");
 assert.equal(sunday.commercialOwner,"Ana");
 assert.equal(sunday.nextActionDate,"2026-12-13");
 assert.equal(sunday.nextActionDateLabel,"Validade da proposta");
 assert.equal(sunday.proposalDueThisWeek,true);
 assert.equal(sent("2026-12-14","").proposalDueThisWeek,false);
 assert.equal(sent("2026-12-09","").proposalDueThisWeek,false);
 assert.equal(sent("2026-02-30","").nextActionDate,undefined);
 assert.equal(sent("2026-12-10","").commercialOwner,"");
});
test("summary totals use only recorded commercial value and conversion requires a linked order",async()=>{
 const {crmNegotiationTotals,crmServiceConversion}=await import("../lib/chatdesk-crm-metrics.ts");
 const items=[
  {commercialOwner:"Ana",stage:"sent",value:100,service:"Instalação"},
  {commercialOwner:"Ana",stage:"sent",service:"Instalação"},
  {stage:"approved",value:200,service:"PMOC"},
  {commercialOwner:"Ana",stage:"converted",value:300,service:"Instalação",orderId:"OS-1"},
  {stage:"converted",service:"PMOC"},
 ];
 assert.deepEqual(crmNegotiationTotals(items),[
  {owner:"",stage:"approved",count:1,value:200},
  {owner:"Ana",stage:"sent",count:2,value:100},
 ]);
 assert.deepEqual(crmServiceConversion(items),[
  {service:"Instalação",count:3,converted:1},
  {service:"PMOC",count:2,converted:0},
 ]);
});

test("commercial follow-up honors scheduled pause and customer opt-out",()=>{
 const created=draft();
 const state=approve(created,{status:"Enviado",updatedAt:"2026-11-20T12:00:00Z"});
 const active=crmItemsForChat(state,chat,caps,stamp)[0];
 assert.equal(active.followUpOverdue,true);
 assert.match(active.stageReason,/Enviado/);
 const optedOut=crmItemsForChat(state,{...chat,optOut:true},caps,stamp)[0];
 assert.equal(optedOut.followUpOverdue,false);
 const paused=crmItemsForChat(state,{...chat,snoozedUntil:"2026-12-02T10:00:00Z"},caps,stamp)[0];
 assert.equal(paused.followUpOverdue,false);
 assert.equal(paused.followUpPausedUntil,"2026-12-02T10:00:00Z");
 assert.equal(crmItemsForChat(state,{...chat,snoozedUntil:"2026-12-01T12:00:00Z"},caps,stamp)[0].followUpOverdue,true);
});
test("opportunity retains the source that was recorded when its budget was created",()=>{
 const conversation={...chat,source:"Indicação"};
 const created=draft(clean(),conversation);
 const saved=created.next.moduleRecords.Orçamentos[0];
 assert.equal(saved.crmSourceChannel,"Indicação");
 assert.equal(crmItemsForChat(created.next,{...conversation,source:"Site"},caps,stamp)[0].source,"Indicação");
});

test("loss records the reason and customer comment and reopens without rewriting the rejected proposal",()=>{
 const created=draft(),base=approve(created,{status:"Enviado"});
 const key=crmItemsForChat(base,chat,caps,stamp)[0].key;
 const target={phone,budgetId:created.budgetId,key};
 const loss=parseCrmAction({...target,action:"loss",reason:"Escopo diferente",comment:"Precisa de equipamento com maior capacidade"});
 assert.throws(()=>parseCrmAction({...loss,reason:"Outro",comment:""}),/motivo/);
 assert.throws(()=>prepareCrmAction(approve(created),chat,loss,stamp),/negociação/);
 const saved=prepareCrmAction(base,chat,loss,stamp,"qa");
 const original=saved.next.moduleRecords.Orçamentos[0];
 assert.equal(original.status,"Recusado");
 assert.equal(original.crmLossBy,"qa");
 assert.equal(original.crmLossComment,loss.comment);
 assert.ok(confirmedCrmAction(prepareOperationalState(base,saved.next,{username:"qa",can:()=>true},stamp.toISOString()),saved,chat));
 assert.equal(prepareCrmAction(saved.next,chat,loss,stamp).replay,true);
 const reopen=parseCrmAction({...target,action:"reopen"});
 assert.throws(()=>prepareCrmAction(saved.next,{...chat,optOut:true},reopen,stamp),/recuperar/);
 const recovered=prepareCrmAction(saved.next,chat,reopen,new Date("2026-12-01T18:00Z"),"qa");
 const [fresh,old]=recovered.next.moduleRecords.Orçamentos;
 assert.deepEqual(old,original);
 assert.equal(fresh.crmReopenedFrom,original.id);
 assert.equal(fresh.value,undefined);
 assert.deepEqual(fresh.purchaseItems,[]);
 assert.equal(fresh.status,"Em elaboração");
 assert.notEqual(fresh.crmLeadKey,original.crmLeadKey);
 assert.ok(confirmedCrmAction(prepareOperationalState(saved.next,recovered.next,{username:"qa",can:()=>true},stamp.toISOString()),recovered,chat));
 assert.equal(prepareCrmAction(recovered.next,chat,reopen,stamp).budgetId,fresh.id);
 assert.equal(crmItemsForChat(recovered.next,chat,caps,stamp).find(item=>item.budgetId===original.id).canReopen,false);
 assert.equal(recovered.next.serviceOrders.length,0);
});

test("a quoted WhatsApp reply closes only the automatic reminder for the current quote revision",()=>{
 const created=draft(),state=approve(created,{status:"Enviado",updatedAt:"2026-11-28T12:00Z"});
 const before=crmItemsForChat(state,chat,caps,stamp)[0];
 const document={id:"request-1",direction:"out",text:"Orçamento",at:"2026-11-28T12:00Z",status:"accepted",
  providerMessageId:"provider-1",budgetDocument:{id:created.budgetId,version:budgetVersion(chatBudgetPreviews(state,phone)[0]),sha256:"fixture"}};
 const task={id:"automatic-1",sourceRule:"crm-quote-no-reply-48h",sourceKey:before.key,status:"Pendente"};
 const conversation={...chat,followUpTask:task,messages:[...chat.messages,document]};
 const unrelated={...incoming("address","Qual o endereço?"),replyToId:"another-message"};
 const quoted={...incoming("reply","Qual o prazo desse orçamento?"),replyToId:document.providerMessageId};
 for(const message of [unrelated,incoming("generic","Oi"),{...quoted,at:"2026-11-27T12:00Z"},{...quoted,at:"2026-12-03T10:00Z"}]){
  const unchanged={...conversation,messages:[...conversation.messages,message]};
  assert.equal(completeAnsweredCrmFollowUp(state,unchanged,stamp),null);
  assert.equal(crmItemsForChat(state,unchanged,caps,stamp)[0].followUpOverdue,true);
 }
 const answered={...conversation,messages:[...conversation.messages,quoted]};
 const item=crmItemsForChat(state,answered,caps,stamp)[0];
 assert.equal(item.proposalResponseAt,quoted.at);
 assert.equal(item.followUpOverdue,false);
 assert.equal(item.stage,"sent");
 const completed=completeAnsweredCrmFollowUp(state,answered,stamp);
 assert.equal(completed.followUpTask.status,"Concluída");
 assert.equal(completed.followUpTask.completedBy,"system-cron");
 assert.equal(completed.messages.length,answered.messages.length+1);
 assert.equal(completeAnsweredCrmFollowUp(state,completed,stamp),null);
 assert.equal(completeAnsweredCrmFollowUp(state,{...answered,companyId:"outra-empresa"},stamp),null);
 assert.equal(completeAnsweredCrmFollowUp(state,{...answered,followUpTask:{...task,sourceRule:undefined}},stamp),null);
 assert.equal(completeAnsweredCrmFollowUp(state,{...answered,followUpTask:{...task,sourceKey:"outra-proposta"}},stamp),null);
 assert.equal(completeAnsweredCrmFollowUp(approve(created,{status:"Enviado",value:2500}),answered,stamp),null);
 assert.equal(completeAnsweredCrmFollowUp(state,{...answered,messages:[...chat.messages,{...document,deliveryStatus:"failed"},quoted]},stamp),null);
});

test("authorized CRM review distinguishes an unquoted proposal answer from unrelated inbound",()=>{
 const created=draft(),state=approve(created,{status:"Enviado",updatedAt:"2026-11-28T12:00Z"});
 const inbound=incoming("message-1","Posso pagar em dez vezes?");
 const different=incoming("message-2","Qual o endereço da loja?");
 const conversation={...chat,messages:[...chat.messages,inbound,different,{...inbound,id:"outgoing",direction:"out"}]};
 const card=crmItemsForChat(state,conversation,caps,stamp)[0];
 assert.ok(card.proposalReview.candidates.some(item=>item.id===inbound.id));
 assert.equal(crmItemsForChat(state,conversation,{draft:false,convert:false,source:false},stamp)[0].proposalReview,undefined);
 const action=parseCrmAction({action:"reviewReply",phone,key:card.key,budgetId:card.budgetId,
  version:card.proposalReview.version,messageId:different.id,kind:"other"});
 const other=prepareCrmAction(state,conversation,action,stamp,"qa");
 assert.equal(crmItemsForChat(other.next,conversation,caps,stamp)[0].followUpOverdue,true);
 const update={...action,messageId:inbound.id,kind:"proposal"};
 const reviewed=prepareCrmAction(other.next,conversation,update,stamp,"qa");
 const saved=prepareOperationalState(other.next,reviewed.next,{username:"qa",can:()=>true},stamp.toISOString());
 assert.ok(confirmedCrmAction(saved,reviewed,conversation));
 assert.equal(crmItemsForChat(saved,conversation,caps,stamp)[0].proposalResponseAt,inbound.at);
 const taskConversation={...conversation,followUpTask:{id:"task",sourceRule:"crm-quote-no-reply-48h",sourceKey:card.key,status:"Pendente"}};
 assert.equal(completeAnsweredCrmFollowUp(saved,taskConversation,stamp).followUpTask.status,"Concluída");
 assert.equal(prepareCrmAction(saved,conversation,update,stamp,"qa").replay,true);
 assert.throws(()=>prepareCrmAction(saved,conversation,{...update,messageId:"outgoing"},stamp),/não está disponível/);
 assert.throws(()=>prepareCrmAction(saved,{...conversation,companyId:"outra"},update,stamp),/não vinculado/);
 const revision={...saved,moduleRecords:{...saved.moduleRecords,Orçamentos:[{...saved.moduleRecords.Orçamentos[0],value:2500}]}};
 assert.throws(()=>prepareCrmAction(revision,conversation,update,stamp),/proposta mudou/);
 assert.equal(crmItemsForChat(revision,conversation,caps,stamp)[0].followUpOverdue,true);
 const corrected=prepareCrmAction(saved,conversation,{...update,kind:"other"},stamp,"qa");
 assert.equal(crmItemsForChat(corrected.next,conversation,caps,stamp)[0].proposalResponseAt,undefined);
});

test("aceite manual vincula mensagem à revisão enviada e aprova uma única vez",()=>{
 const created=draft(),state=approve(created,{status:"Enviado",updatedAt:"2026-11-28T12:00Z"});
 const [budget]=chatBudgetPreviews(state,phone);
 const document={id:"sent",direction:"out",text:"Orçamento",at:"2026-11-28T12:00Z",status:"accepted",
  providerMessageId:"provider-current",budgetDocument:{id:budget.id,version:budgetVersion(budget),sha256:"fixture"}};
 const inbound={...incoming("accept","Confirmo a aprovação"),replyToId:document.providerMessageId};
 const conversation={...chat,messages:[...chat.messages,document,inbound]};
 const card=crmItemsForChat(state,conversation,caps,stamp)[0];
 assert.ok(card.proposalReview.acceptanceCandidates.some(row=>row.id===inbound.id));
 const action=parseCrmAction({action:"reviewReply",phone,key:card.key,budgetId:card.budgetId,
  version:card.proposalReview.version,messageId:inbound.id,kind:"acceptance"});
 const prepared=prepareCrmAction(state,conversation,action,stamp,"qa");
 const saved=prepareOperationalState(state,prepared.next,{username:"qa",can:()=>true},stamp.toISOString());
 assert.equal(saved.moduleRecords.Orçamentos[0].status,"Aprovado");
 assert.ok(confirmedCrmAction(saved,prepared,conversation));
 assert.equal(prepareCrmAction(saved,conversation,action,stamp).replay,true);
 assert.equal(crmItemsForChat(saved,conversation,caps,stamp)[0].acceptanceEvidenceAt,inbound.at);
 const conversion=prepareCrmAction(saved,conversation,{action:"convert",phone,budgetId:budget.id},stamp);
 const converted=prepareOperationalState(saved,conversion.next,{username:"qa",can:()=>true},stamp.toISOString());
 const [order]=converted.serviceOrders;
 assert.equal(order.sourceBudgetId,budget.id);
 assert.equal(order.crmAcceptedMessageAt,inbound.at);
 assert.equal(order.date,"");
 assert.equal(order.time,"");
 const interval=state=>crmItemsForChat(state,conversation,caps,stamp)[0].approvalVisitDays;
 assert.equal(interval(converted),undefined);
 const schedule=(date,time)=>prepareOperationalState(converted,{...converted,serviceOrders:[{...order,date,time}]},{username:"qa",can:()=>true},stamp.toISOString());
 assert.equal(interval(schedule("2026-12-02","08:00")),1);
 assert.equal(interval(schedule("2026-12-01","12:00")),0);
 assert.equal(interval(schedule("2026-12-01","11:59")),undefined);
 const revised={...saved,moduleRecords:{...saved.moduleRecords,Orçamentos:[{...saved.moduleRecords.Orçamentos[0],value:170}]}};
 assert.throws(()=>prepareCrmAction(revised,conversation,{action:"convert",phone,budgetId:budget.id},stamp),/revisão aprovada mudou/);
 assert.deepEqual(saved.serviceOrders,[]);
 assert.throws(()=>prepareCrmAction(state,{...conversation,messages:[...chat.messages,inbound]},action,stamp),/não está disponível/);
 assert.throws(()=>prepareCrmAction(state,{...conversation,messages:[...chat.messages,document,{...inbound,replyToId:"previous"}]},action,stamp),/não está disponível/);
 assert.throws(()=>prepareCrmAction(state,{...conversation,optOut:true},action,stamp),/proposta mudou/);
});
test("CRM draft preserves collected facts and explicit deal type without copying another request or setting prices",()=>{
 const conversation={...chat,messages:[
  incoming("old","Avenida Antiga 1","2026-12-01T14:00Z"),
  incoming("demand","Orçamento para instalar um ar","2026-12-01T15:00Z"),
  incoming("details","Rua das Flores 20; sala 4; 12000 BTUs","2026-12-01T15:10Z"),
  incoming("new","Novo orçamento para higienização na Rua Nova 15","2026-12-01T15:20Z"),
 ]};
 const state=clean(), card=crmItemsForChat(state,conversation,caps,stamp)[0];
 assert.equal(crmItemsForChat(state,conversation,{draft:false,convert:false,source:false},stamp)[0].draftContext,undefined);
 assert.ok(card.draftContext.some(row=>row.field==="address"&&row.text==="Rua das Flores 20"));
 assert.ok(card.draftContext.some(row=>row.field==="room"&&row.text==="sala 4"));
 assert.ok(card.draftContext.some(row=>row.field==="capacity"&&row.text.includes("12000")));
 assert.ok(!card.draftContext.some(row=>/Antiga|Nova/.test(row.text)));
 const action=parseCrmAction({action:"draft",key:card.key,phone,businessKind:"recurring",contextVersion:card.draftContextVersion});
 assert.throws(()=>parseCrmAction({...action,businessKind:"desconhecido"}),/tipo de oportunidade/);
 const changed={...conversation,messages:conversation.messages.map(message=>message.id==="details"
  ?{...message,text:"Rua Corrigida 10; sala 4; 12000 BTUs"}:message)};
 assert.throws(()=>prepareCrmAction(state,changed,action,stamp),/dados do atendimento mudaram/);
 const prepared=prepareCrmAction(state,conversation,action,stamp);
 const saved=prepareOperationalState(state,prepared.next,{username:"qa",can:()=>true},stamp.toISOString());
 const quote=saved.moduleRecords.Orçamentos[0];
 assert.ok(confirmedCrmAction(saved,prepared,conversation));
 assert.equal(quote.crmBusinessKind,"recurring");
 assert.deepEqual(quote.crmDraftContext,card.draftContext);
 assert.deepEqual(quote.purchaseItems,[]);
 assert.equal(quote.value,undefined);
 assert.equal(quote.structureId,undefined);
 assert.equal(crmItemsForChat(saved,conversation,caps,stamp)[0].businessKind,"recurring");
 assert.equal(prepareCrmAction(saved,conversation,action,stamp).replay,true);
});

test("commercial follow-up ignores opted out contact",()=>{const created=draft();const state=approve(created,{status:"Enviado",updatedAt:"2026-11-20T12:00:00Z"});assert.equal(crmItemsForChat(state,chat,caps,stamp)[0].followUpOverdue,true);assert.equal(crmItemsForChat(state,{...chat,optOut:true},caps,stamp)[0].followUpOverdue,false);});
