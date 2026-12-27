import test from "node:test";
import assert from "node:assert/strict";
import {processTechnicalCommand} from "../lib/proar-technical-command.ts";
import {claimTechnicalChat} from "../lib/proar-technical-chat-owner.ts";
const companyId="fixture-tenant",customer="5511999990100",staff="5511999990101",other="5511999990102",origin={channel:"2",instance:"fixture",accountNumber:"5511999990103"},reference="ABCDEF123456",botId="local:incoming",now=Date.parse("2026-12-26T22:00:00Z"),at=new Date(now).toISOString(),secret="fixture-secret";
function fixture(){
 const settings={companyId,botEnabled:true,profile:{technicalHandoffAlerts:true,technicalRecipients:[{name:"Técnico A",phone:staff},{name:"Técnico B",phone:other}]}};
 let chat={companyId,phone:customer,channelId:"2",name:"Fictício",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:true,optOut:false,assistantHandoffAt:at,messages:[{id:"incoming",direction:"in",origin,at,text:"Sintoma"},{id:botId,direction:"out",actor:"local-assistant",assistantDisposition:"handoff",origin,at,text:"Atendimento encaminhado"}]};
 let record={companyId,reference,botId,createdAt:now,revision:1,state:{companyId,reference,connection:origin,customerPhone:customer,recipientPhones:[staff,other],expiresAt:now+3600000,processed:[]}};
 let writes=0;
 const deps={enabled:true,secret,settings:async()=>settings,record:async()=>record,chat:async(id,phone,channel)=>{assert.equal(id,companyId);assert.equal(phone,customer);assert.equal(channel,"2");return chat;},verify:async()=>true,
 reserve:async(r,e,t)=>{const next=claimTechnicalChat(chat,settings,r,origin,e.phone,secret,t);if(!next)return false;chat=next;return true;},
 commit:async(prior,state)=>{assert.equal(prior.revision,record.revision);writes++;record={...prior,state:structuredClone(state),revision:prior.revision+1};return record;}
 };
 return {deps,record:()=>record,writes:()=>writes,claimCentral:()=>{chat={...chat,assignee:"central"};}};
}
const event=(id,text,phone=staff,source=origin)=>({companyId,phone,origin:source,id,text,at:now});
test("authorized claim, preview and explicit confirmation persist one pending dispatch to the original chat",async()=>{
 const f=fixture(),run=e=>processTechnicalCommand(e,f.deps,now);
 assert.equal((await run(event("claim","ASSUMIR "+reference))).status,"saved");
 assert.equal((await run(event("compete","ASSUMIR "+reference,other))).status,"blocked");
 assert.equal((await run(event("draft","RESPONDER "+reference+" Texto técnico fictício"))).status,"saved");
 assert.equal(f.record().state.pendingDispatch,undefined);
 assert.equal((await run(event("bad","CONFIRMAR ENVIO "+reference+" 0000000000"))).status,"blocked");
 const token=f.record().state.draft.token,confirmation=event("confirm","CONFIRMAR ENVIO "+reference+" "+token);
 const result=await run(confirmation);
 assert.equal(result.status,"pending_dispatch");assert.equal(f.record().state.pendingDispatch.text,"Texto técnico fictício");assert.equal(f.record().state.pendingDispatch.confirmationEventId,"confirm");
 assert.equal(f.record().state.connection.accountNumber,origin.accountNumber);assert.equal(f.record().state.customerPhone,customer);
 assert.equal((await run(confirmation)).status,"blocked");assert.equal((await run(event("new","RESPONDER "+reference+" Outro texto"))).status,"blocked");assert.equal(f.writes(),3);
});
test("unknown staff, account mismatch, disabled feature, unverified origin and Central takeover do not write",async()=>{
 const f=fixture(),e=event("claim","ASSUMIR "+reference);
 for(const [input,deps] of [[event("x","ASSUMIR "+reference,"5511999990199"),f.deps],[event("y","ASSUMIR "+reference,staff,{...origin,channel:"principal"}),f.deps],[e,{...f.deps,enabled:false}],[e,{...f.deps,verify:async()=>false}],[event("z","texto comum"),f.deps]])assert.notEqual((await processTechnicalCommand(input,deps,now)).status,"saved");
 f.claimCentral();assert.equal((await processTechnicalCommand(e,f.deps,now)).status,"blocked");assert.equal(f.writes(),0);
});
