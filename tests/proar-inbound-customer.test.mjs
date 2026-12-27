import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {matchInboundCustomer,inboundOrderSummary,inboundMatchTarget,attachInboundCustomerMatch,customerMatchForChat} from "../lib/proar-inbound-customer.ts";
import {customerCoverageSummary} from "../lib/proar-customer-coverage-summary.ts";
import {customerHistorySummary} from "../lib/proar-customer-history-summary.ts";
const companyId="SIM",phone="5517999990000",account="551721222806",origin={channel:"principal",instance:"test",accountNumber:account},checkedAt="2026-12-26T21:00:00Z";
const c={id:"C1",phone:"(17) 99999-0000",whatsapp:"+55 17 99999-0000",status:"Ativo",name:"Cliente fictício",address:"Rua fictícia"};
const row={id:"incoming",direction:"in",at:"2026-12-26T20:59:00Z",text:"Olá",origin};
const chat=(extra={})=>({companyId,phone,name:"Contato",sector:"Geral",stage:"Novo contato",assignee:"",botPaused:false,optOut:false,messages:[row],requests:[],revision:1,updatedAt:row.at,...extra});
const snapshot={status:"found",customerId:"C1",companyId,phone,channel:origin.channel,accountNumber:account,instance:"test",sourceEventId:"incoming",checkedAt};
test("exact canonical phone match checks both customer phone fields without consulting name or guessing ninth digit",()=>{
 assert.deepEqual(matchInboundCustomer([c],phone),{status:"found",customerId:"C1"});
 assert.deepEqual(matchInboundCustomer([{...c,phone:"",whatsapp:"(17)99999-0000"}],phone),{status:"found",customerId:"C1"});
 assert.deepEqual(matchInboundCustomer([{...c,phone:"(17)9999-0000",whatsapp:""}],phone),{status:"not_found"});
 assert.equal(matchInboundCustomer([c],"123").status,"invalid_phone");
});
test("ambiguous and inactive matches never provide a linked id",()=>{
 for(const customers of [[c,{...c,id:"C2"}],[c,{...c,phone:"5517999999999",whatsapp:""}],[{...c,id:""}]])assert.deepEqual(matchInboundCustomer(customers,phone),{status:"ambiguous"});
 for(const status of ["Inativo","Bloqueado",""])assert.deepEqual(matchInboundCustomer([{...c,status}],phone),{status:"inactive"});
});
test("match is attached only to the exact latest incoming event and same tenant/account/instance/customer number",()=>{
 const original=chat(),before=structuredClone(original),linked=attachInboundCustomerMatch(original,phone,snapshot);
 assert.deepEqual(original,before);assert.deepEqual(linked.inboundCustomerMatch,snapshot);
 assert.equal(customerMatchForChat(linked,companyId,"principal",account).status,"found");
 for(const ch of [chat({phone:"5517999998888"}),chat({companyId:"OTHER"}),chat({messages:[{...row,origin:{...origin,accountNumber:"5517999998888"}}]}),chat({messages:[{...row,origin:undefined}]}),chat({messages:[row,{...row,id:"new"}]}),chat({messages:[{...row,id:"new",at:"2026-12-26T21:01:00Z"},row]})]){
  assert.equal(inboundMatchTarget(ch,companyId,phone,origin,"incoming"),false);assert.equal(attachInboundCustomerMatch(ch,phone,snapshot),null);
 }
 assert.equal(attachInboundCustomerMatch(original,phone,{...snapshot,phone:"5517999998888"}),null);
 assert.equal(customerMatchForChat(linked,companyId,"principal","5517999998888"),null);
 assert.equal(customerMatchForChat({...linked,messages:[row,{...row,id:"new"}]},companyId,"principal",account),null);
});
test("additional channels retain independent matches for the same customer and never reuse principal provenance",()=>{
 const commercial={...origin,channel:"2",instance:"commercial",accountNumber:"5517999991111"};
 const conversation=chat({channelId:"2",messages:[{...row,origin:commercial}]});
 const extra={...snapshot,channel:"2",instance:commercial.instance,accountNumber:commercial.accountNumber};
 assert.equal(attachInboundCustomerMatch(conversation,phone,snapshot),null);
 const matched=attachInboundCustomerMatch(conversation,phone,extra);
 assert.equal(customerMatchForChat(matched,companyId,"2",commercial.accountNumber).customerId,"C1");
 assert.equal(customerMatchForChat(matched,companyId,"principal",account),null);
});

test("internal registry failure does not drop the incoming message and retry refreshes the exact same turn",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/proar-inbound-customer-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let current=chat(),fail=true,checks=0;
 const refresh=runInNewContext(source+"\nrefreshInboundCustomerMatch",{attachInboundCustomerMatch,inboundMatchTarget,matchInboundCustomer,Date,
  loadAutonomousState:async(id)=>{assert.equal(id,companyId);checks++;if(fail)throw Error("offline");return {state:{customers:[c],serviceOrders:[{id:"OS1",customerId:"C1",status:"Agendada",date:"2026-12-28"}]}};},
  changeChat:async(id,to,fn)=>{assert.equal(id,companyId);assert.equal(to,phone);current=fn(current)||current;return {chat:current};}
 });
 assert.equal(await refresh(companyId,phone,origin,row.id,current),undefined);
 assert.equal(current.inboundCustomerMatch.status,"unavailable");assert.equal(current.messages.length,1);
 fail=false;await refresh(companyId,phone,origin,row.id,current);
 assert.equal(current.inboundCustomerMatch.customerId,"C1");assert.equal(current.inboundCustomerMatch.status,"found");assert.equal(current.inboundCustomerMatch.orders.openCount,1);
 await refresh(companyId,phone,origin,row.id,current);assert.equal(checks,2);
});

test("OS summary counts only explicit unique customer links and separates overdue, drafts and waiting third parties",()=>{
 const orders=[
  {id:"1",customerId:"C1",status:"Agendada",date:"2026-12-25"},
  {id:"2",customerId:"C1",status:"Agendada",date:"2026-12-28"},
  {id:"3",customerId:"C1",status:"Aguardando peça",date:"2026-12-25"},
  {id:"4",customerId:"C1",status:"Rascunho",date:"2026-12-25"},
  {id:"5",customerId:"C1",status:"Concluída",date:"2026-12-25"},
  {id:"6",customerId:"C1",status:"Cancelada",date:"2026-12-25"},
  {id:"7",customerId:"C2",client:c.name,status:"Agendada",date:"2026-12-25"},
  {id:"8",client:c.name,status:"Agendada",date:"2026-12-25"}
 ];
 const before=structuredClone(orders),now=new Date("2026-12-26T21:00:00Z");
 assert.deepEqual(inboundOrderSummary(c,orders,now),{status:"verified",openCount:3,lateCount:1,draftCount:1,legacyUnlinked:true});
 assert.deepEqual(matchInboundCustomer([c],phone,orders,now).orders,inboundOrderSummary(c,orders,now));
 assert.equal(matchInboundCustomer([c,{...c,id:"C2"}],phone,orders,now).orders,undefined);
 assert.deepEqual(orders,before);
});
test("duplicate IDs and missing order status prevent a confident history summary",()=>{
 const now=new Date("2026-12-26T21:00:00Z"),base={id:"X",customerId:"C1",status:"Agendada"};
 for(const orders of [[base,{...base,customerId:"OTHER"}],[{...base,id:""}],[{...base,status:""}]])assert.deepEqual(inboundOrderSummary(c,orders,now),{status:"needs_review"});
 assert.deepEqual(inboundOrderSummary(c,[],now),{status:"verified",openCount:0,lateCount:0,draftCount:0,legacyUnlinked:false});
});

test("live customer verification is read-only, freshly reads OS and isolates all WhatsApp account scopes",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/conferir-cadastro/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let authenticated=true,permitted=true,visible=true,sessionCompany=companyId,serverOrigin=origin,conversation=chat(),orders=[],erpReads=0,chatReads=0,changeDuringRead=false;
 const handler=runInNewContext(source+"\nGET",{
  NextResponse:{json:(body,{status})=>({body,status})},Date,
  chatAccess:()=>authenticated?{companyId:sessionCompany,actor:{},session:{}}:null,
  hasPermission:()=>permitted,canReadChat:()=>visible,
  assertActiveWhatsAppCompany:async(id)=>assert.equal(id,companyId),
  readChat:async(id,p,ch)=>{assert.equal(id,companyId);assert.equal(p,phone);assert.equal(ch,conversation.channelId);chatReads++;return changeDuringRead&&chatReads%2===0?{...conversation,messages:[...conversation.messages,{...row,id:"new"}]}:conversation;},
  additionalChannel:v=>v,evolutionConnection:async()=>({config:{instance:"test"}}),
  extraEvolutionConfig:()=>({instance:"commercial"}),
  verifiedWhatsAppOrigin:async(config,ch)=>{assert.equal(config.instance,serverOrigin.instance);assert.equal(ch,serverOrigin.channel);return serverOrigin;},
  inboundMatchTarget,matchInboundCustomer,customerHistorySummary,customerCoverageSummary,
  loadAutonomousState:async(id)=>{assert.equal(id,companyId);erpReads++;return {state:{customers:[c],serviceOrders:orders,moduleRecords:{Equipamentos:[]}}};}
 });
 const req=(ch="principal",acc=account,event=row.id,tenant=companyId)=>({headers:{get:()=>tenant},nextUrl:{searchParams:new URLSearchParams({channel:ch,account:acc,event,phone})}});
 let result=await handler(req());assert.equal(result.status,200);assert.equal(result.body.match.status,"found");assert.equal(result.body.match.orders.openCount,0);assert.equal(result.body.match.customerId,undefined);assert.equal(result.body.match.history.service.completedCount,0);
 orders=[{id:"OS1",customerId:"C1",status:"Agendada",date:"2026-12-29"}];result=await handler(req());assert.equal(result.body.match.orders.openCount,1);
 for(const channel of ["2","3","4"]){
  serverOrigin={channel,instance:"commercial",accountNumber:"5517999991111"};conversation=chat({channelId:channel,messages:[{...row,origin:serverOrigin}]});
  result=await handler(req(channel,serverOrigin.accountNumber));assert.equal(result.status,200);assert.equal(result.body.match.channel,channel);assert.equal(result.body.match.orders.openCount,1);
  const reads=erpReads;assert.equal((await handler(req(channel,account))).status,409);assert.equal(erpReads,reads);
 }
 const reads=erpReads;assert.equal((await handler(req("5"))).status,422);
 permitted=false;assert.equal((await handler(req("4",serverOrigin.accountNumber))).status,403);permitted=true;
 authenticated=false;assert.equal((await handler(req("4",serverOrigin.accountNumber))).status,403);authenticated=true;
 assert.equal((await handler(req("4",serverOrigin.accountNumber,row.id,"OTHER"))).status,403);
 visible=false;assert.equal((await handler(req("4",serverOrigin.accountNumber))).status,404);visible=true;
 assert.equal(erpReads,reads);
 conversation={...conversation,messages:[{...row,origin:serverOrigin},{...row,id:"new",origin:serverOrigin}]};assert.equal((await handler(req("4",serverOrigin.accountNumber))).status,409);assert.equal(erpReads,reads);
 conversation=chat({channelId:"4",messages:[{...row,origin:serverOrigin}]});chatReads=0;changeDuringRead=true;
 assert.equal((await handler(req("4",serverOrigin.accountNumber))).status,409);
 assert.equal(conversation.messages.length,1);assert.equal(conversation.inboundCustomerMatch,undefined);
});
