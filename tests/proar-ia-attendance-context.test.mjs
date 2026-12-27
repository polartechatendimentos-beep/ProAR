import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {verifiedContextEvent,buildAttendanceSystemContext,statusDraftForOrder} from "../lib/proar-attendance-system-context.ts";
import {canReadChat} from "../lib/chatdesk-local.ts";
const company="a",phone="5517999990000",account="551721222806",at="2026-12-26T18:00:00Z",now=new Date(at);
const message={id:"event-1",direction:"in",text:"Como está minha OS?",at,origin:{channel:"principal",instance:"primary",accountNumber:account}};
const chat={companyId:company,phone,name:"Maria",sector:"Técnico",stage:"Em atendimento",assignee:"",revision:2,botPaused:true,optOut:false,messages:[message],requests:[],updatedAt:at,orderId:"OS1"};
const state={customers:[{id:"c1",name:"MARIA",phone,status:"Ativo"},{id:"c2",name:"MARIA",phone:"5517999990001",status:"Ativo"}],serviceOrders:[{id:"OS1",customerId:"c1",client:"MARIA",service:"Conserto",date:"2026-12-25",time:"08:00",status:"Agendada"},{id:"OS2",customerId:"c2",client:"MARIA",service:"SEGREDO",date:"2026-12-25",status:"Agendada"},{id:"OS3",client:"MARIA",service:"SEM VINCULO",status:"Agendada"},{id:"RASC",customerId:"c1",date:"2026-12-25",status:"Rascunho"}],moduleRecords:{Equipamentos:[{id:"e1",customerId:"c1"},{id:"e2",customerId:"c2"}]}};
test("verified event is required, and cannot be reused after a new message, opt-out or different account",()=>{
 assert.equal(verifiedContextEvent(chat,company,"principal",account,message.id),true);
 assert.equal(verifiedContextEvent(chat,"b","principal",account,message.id),false);
 assert.equal(verifiedContextEvent(chat,company,"2",account,message.id),false);
 assert.equal(verifiedContextEvent(chat,company,"principal","5517996736274",message.id),false);
 assert.equal(verifiedContextEvent({...chat,messages:[message,{...message,id:"new"}]},company,"principal",account,message.id),false);
 assert.equal(verifiedContextEvent({...chat,optOut:true},company,"principal",account,message.id),false);
 assert.equal(verifiedContextEvent({...chat,messages:[{...message,text:"Não quero mais receber mensagens"}]},company,"principal",account,message.id),false);
});
test("only explicit IDs for unique customer phone are used, draft excluded from open and late counts",()=>{
 const r=buildAttendanceSystemContext(state,chat,now);
 assert.equal(r.status,"found");assert.equal(r.customer.id,"c1");assert.equal(r.count,2);assert.equal(r.openCount,1);assert.equal(r.lateCount,1);assert.equal(r.equipmentCount,1);assert.equal(r.linkedOrderId,"OS1");
 assert.doesNotMatch(JSON.stringify(r),/SEGREDO|SEM VINCULO|OS2|OS3|5517999990000/);
 assert.equal(statusDraftForOrder(r,"OS1",false),null);assert.equal(statusDraftForOrder(r,"OS2",true),null);assert.equal(statusDraftForOrder(r,"RASC",true),null);assert.match(statusDraftForOrder(r,"OS1",true),/OS1.*Agendada/);
});
test("duplicate phone, inactive customer and duplicate OS IDs block the consultation",()=>{
 for(const data of [{...state,customers:[...state.customers,{id:"c3",name:"Outra",phone}]},{...state,customers:[{...state.customers[0],status:"Inativo"}]},{...state,serviceOrders:[...state.serviceOrders,{...state.serviceOrders[0]}]}]){
  const r=buildAttendanceSystemContext(data,chat,now);assert.equal(r.status,"unresolved");assert.equal(r.orders.length,0);
 }
});
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/atendimento/ia-context/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function fixture({actor={admin:true,sectors:[]},allowed=true,chatData=chat,canonical=company,initialAccount=account,afterAccount=account,header=company}={}){
 let reads=0,originChecks=0;
 const api=runInNewContext(source+"\n({GET})",{NextResponse:Response,assertActiveWhatsAppCompany:async()=>{},evolutionConnection:async()=>({config:{instance:'primary'}}),extraEvolutionConfig:()=>null,verifiedWhatsAppOrigin:async()=>({channel:'principal',instance:'primary',accountNumber:++originChecks===1?initialAccount:afterAccount}),chatAccess:()=>({companyId:company,actor,session:{permissions:[]}}),hasPermission:()=>allowed,canReadChat,readChat:async()=>chatData,verifiedContextEvent,buildAttendanceSystemContext,getState:async()=>{reads++;return Response.json({canonicalCompanyId:canonical,state});}});
 const params={companyId:company,channel:"principal",phone,accountNumber:account,eventId:message.id};
 return {get:overrides=>api.GET({headers:new Headers({"X-Proar-Company-ID":header}),nextUrl:new URL("https://fixture.invalid/?"+new URLSearchParams({...params,...overrides}))}),reads:()=>reads};
}
test("route checks company, permission, sector and latest proven event before read",async()=>{
 const f=fixture();assert.equal((await f.get({companyId:"b"})).status,403);assert.equal((await f.get({eventId:"old"})).status,409);assert.equal(f.reads(),0);
 const deny=fixture({allowed:false});assert.equal((await deny.get({})).status,403);assert.equal(deny.reads(),0);
 const sector=fixture({actor:{admin:false,sectors:["Comercial"]}});assert.equal((await sector.get({})).status,404);assert.equal(sector.reads(),0);
 const mismatch=fixture({initialAccount:"5517999999999"});assert.equal((await mismatch.get({})).status,409);assert.equal(mismatch.reads(),0);
 const changed=fixture({afterAccount:"5517999999999"});assert.equal((await changed.get({})).status,409);assert.equal(changed.reads(),1);
 const headerDenied=fixture({header:"b"});assert.equal((await headerDenied.get({})).status,403);assert.equal(headerDenied.reads(),0);
 const cross=fixture({canonical:"b"});assert.equal((await cross.get({})).status,503);
 const ok=await f.get({});assert.equal(ok.status,200);assert.equal(ok.headers.get("Cache-Control"),"private, no-store");assert.equal((await ok.json()).customer.id,"c1");
});
