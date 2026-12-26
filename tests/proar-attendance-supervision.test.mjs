import test from "node:test";
import assert from "node:assert/strict";
import {attendanceSupervision} from "../lib/proar-attendance-supervision.ts";
const companyId="SIM",account="5517999990000",origin={channel:"principal",instance:"fixture",accountNumber:account},at="2026-12-26T20:00:00Z";
const inbound={id:"in",direction:"in",text:"Meu ar não gela",at,origin};
const reply={id:"local:in",direction:"out",actor:"local-assistant",status:"accepted",text:"Entendi. Está saindo ar normalmente?",at,origin};
const chat=(messages,extra={})=>({companyId,phone:"5517999991111",name:"Cliente fictício",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:false,optOut:false,messages,requests:[],revision:1,updatedAt:at,...extra});
const inspect=(c)=>attendanceSupervision(c,companyId,"principal",account);
test("supervision distinguishes fresh customer input and a verified pending question",()=>{
 assert.equal(inspect(chat([inbound])).state,"awaiting_response");
 const pending=inspect(chat([inbound,reply]));
 assert.equal(pending.state,"waiting_customer");assert.equal(pending.pendingQuestion,"Está saindo ar normalmente?");
 assert.match(pending.reply.delivery,/entrega não confirmada/);
 assert.equal(inspect(chat([inbound,{...reply,deliveryStatus:"read"}])).reply.delivery,"Lida");
 assert.equal(inspect(chat([inbound,reply,{...inbound,id:"next",text:"Sim"}])).state,"awaiting_response");
});
test("manual ownership, opt-out, paused handoff and failed delivery remain distinct",()=>{
 assert.equal(inspect(chat([inbound,reply],{assignee:"staff"})).state,"human");
 assert.equal(inspect(chat([inbound,reply],{optOut:true})).state,"optout");
 assert.equal(inspect(chat([inbound,reply],{botPaused:true,assistantHandoffAt:at})).state,"handoff");
 assert.equal(inspect(chat([inbound,{...reply,deliveryStatus:"failed"}])).state,"failed");
 assert.equal(inspect(chat([inbound,{...reply,status:"processing"}])).state,"pending_delivery");
 assert.equal(inspect(chat([inbound,{...reply,status:"unknown"}])).state,"failed");
 assert.equal(inspect(chat([inbound,{...reply,direction:"event",status:"blocked-context"}])).reply.delivery,"Envio bloqueado");
});
test("unverified accounts, edited last messages and other companies expose no history",()=>{
 for(const c of [chat([inbound,{...reply,origin:{...origin,instance:"different"}}]),chat([{...inbound,origin:undefined},reply]),chat([inbound,{...reply,editedAt:at}]),chat([inbound,reply],{companyId:"OTHER"}),chat([inbound,reply],{channelId:"whatsapp2"})]){
  const data=inspect(c);assert.equal(data.state,"unverified");assert.equal(data.customer,undefined);assert.equal(data.reply,undefined);
 }
});
test("human response ends old assistant context, and source chat is not mutated",()=>{
 const c=chat([inbound,reply,{...reply,id:"human",actor:"Atendente",text:"Vou verificar."}]);
 const before=structuredClone(c),result=inspect(c);
 assert.equal(result.state,"answered");assert.equal(result.reply,undefined);assert.deepEqual(c,before);
});
