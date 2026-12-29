import test from "node:test";
import assert from "node:assert/strict";
import {attendanceSupervision} from "../lib/proar-attendance-supervision.ts";
import {iaChannelReadiness,additionalPilotStatus} from "../lib/proar-ia-channel-readiness.ts";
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

test("additional WhatsApp supervision never asks the operator to wait for an autonomous response",()=>{
 for(const channel of ["2","3","4"]){
  const number="5517999992222",incoming={...inbound,origin:{channel,instance:"extra-"+channel,accountNumber:number}};
  const c=chat([incoming],{channelId:channel});
  const result=attendanceSupervision(c,companyId,channel,number);
  assert.equal(result.state,"awaiting_response");assert.match(result.next,/A equipe deve responder/);assert.doesNotMatch(result.next,/IA respondeu/);
  assert.equal(attendanceSupervision(c,companyId,channel,account).state,"unverified");
 }
});
test("channel readiness is based on verified unique accounts and saved settings, not the display label",()=>{
 const accounts=[{channel:"principal",accountNumber:account,label:"Comercial"},{channel:"2",accountNumber:"551721222806",label:"Geral"},{channel:"3",accountNumber:"5517999993333"}];
 const config={companyId,botEnabled:true,botActivatedAt:at,botTestPhone:"5517999994444",autonomous:{enabled:true,bookingEnabled:true,serviceIds:["S1"]}};
 const before=structuredClone({accounts,config});
 let rows=iaChannelReadiness(companyId,accounts,true,config);
 assert.deepEqual(rows.map(r=>r.state),["pilot","assisted","assisted","unverified"]);
 assert.equal(rows[0].label,"Comercial");assert.equal(rows[1].label,"Geral");assert.equal(rows[0].booking,true);
 assert.equal(rows[1].prices,false);assert.equal(rows[1].booking,false);
 rows=iaChannelReadiness(companyId,accounts,true,{...config,botTestPhone:""});
 assert.equal(rows[0].state,"enabled");assert.equal(rows[1].state,"assisted");
 assert.match(rows[0].description,/Entrega real precisa ser conferida/);
 assert.equal(iaChannelReadiness(companyId,accounts,true,{...config,botEnabled:false})[0].state,"paused");
 assert.equal(iaChannelReadiness(companyId,accounts,true,{...config,botActivatedAt:"invalid"})[0].state,"paused");
 assert.equal(iaChannelReadiness(companyId,accounts,true,{...config,companyId:"OTHER"})[0].state,"unverified");
 assert.ok(iaChannelReadiness(companyId,accounts,false,config).every(r=>r.state==="unverified"&&!r.number));
 assert.deepEqual({accounts,config},before);
});
test("duplicated account numbers or connection conflicts never appear ready for automation",()=>{
 const accounts=[{channel:"principal",accountNumber:account},{channel:"2",accountNumber:account},{channel:"3",conflict:true},{channel:"4",accountNumber:"invalid"}];
 const config={companyId,botEnabled:true,botActivatedAt:at,autonomous:{enabled:true,bookingEnabled:true,serviceIds:["S1"]}};
 const rows=iaChannelReadiness(companyId,accounts,true,config);
 assert.deepEqual(rows.map(r=>r.state),["conflict","conflict","conflict","unverified"]);
 assert.ok(rows.every(r=>!r.number&&!r.prices&&!r.booking));
});

test("status do piloto de outro número é consultivo e vinculado à origem real",()=>{
 const origin={channel:"2",accountNumber:"551721222806",instance:"fixture-extra"};
 const profile={channelId:"2",name:"Geral",department:"Geral",revision:4,assistantPilot:{accountNumber:origin.accountNumber,instance:origin.instance,activatedAt:at}};
 assert.equal(additionalPilotStatus(false,origin,profile),"server_disabled");
 assert.equal(additionalPilotStatus(true,origin,undefined),"unknown");
 assert.equal(additionalPilotStatus(true,origin,{...profile,assistantPilot:undefined}),"not_configured");
 assert.equal(additionalPilotStatus(true,{...origin,instance:"different"},profile),"account_changed");
 assert.equal(additionalPilotStatus(true,origin,profile),"configured");
 const config={companyId,botEnabled:true,botActivatedAt:at,botTestPhone:"5517999994444",autonomous:{enabled:true,bookingEnabled:true,serviceIds:["S1"]}};
 const accounts=[{channel:"2",accountNumber:origin.accountNumber,label:"Geral",pilotStatus:"configured"}];
 const pilot=iaChannelReadiness(companyId,accounts,true,config)[1];
 assert.equal(pilot.state,"pilot");assert.equal(pilot.booking,true);assert.match(pilot.description,/limitado ao contato de teste/);
 assert.equal(iaChannelReadiness(companyId,accounts,true,{...config,botTestPhone:""})[1].state,"assisted");
 for(const pilotStatus of ["server_disabled","unknown","not_configured","account_changed"]){
  assert.equal(iaChannelReadiness(companyId,[{...accounts[0],pilotStatus}],true,config)[1].state,"assisted");
 }
 assert.equal(iaChannelReadiness(companyId,[...accounts,{channel:"principal",accountNumber:origin.accountNumber}],true,config)[1].state,"conflict");
});
