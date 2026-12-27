import test from "node:test";
import assert from "node:assert/strict";
import {explicitResolution,iaResolutionEvidence} from "../lib/proar-ia-resolution.ts";
const now=new Date("2026-12-27T12:00:00Z"),companyId="fixture",origin={channel:"2",instance:"fixture-only",accountNumber:"551721222806"},phone="5517999990010";
const inbound={id:"a",direction:"in",origin,at:"2026-12-27T10:00:00Z",text:"Como limpar o filtro?"};
const reply={id:"local:a",direction:"out",origin,at:"2026-12-27T10:01:00Z",text:"Resposta fictícia",actor:"local-assistant",status:"accepted",providerMessageId:"fixture",deliveryStatus:"delivered"};
const close={id:"b",direction:"in",origin,at:"2026-12-27T10:02:00Z",text:"Funcionou agora, obrigado!"};
const c=(messages=[inbound,reply,close],extra={})=>({companyId,phone,channelId:"2",messages,botPaused:false,assignee:"",optOut:false,...extra});
const report=(items,partial=false)=>iaResolutionEvidence(companyId,[{channel:"2",items,partial}],null,1,now);
test("affirmation must be unambiguous and not merely thanks or an unresolved statement",()=>{
 for(const s of ["Funcionou agora, obrigado!","Resolveu.","Minha dúvida foi esclarecida","Sim, deu certo"])assert.equal(explicitResolution(s),true,s);
 for(const s of ["ok","sim","obrigado","não resolveu","resolveu?","funcionou mas voltou","se resolveu","resolveu outro problema","deu certo?"])assert.equal(explicitResolution(s),false,s);
});
test("explicit resolution after exact delivered assistant response is evidence, acceptance alone or new demand is not",()=>{
 assert.equal(report([c()]).observedPercent,100);
 for(const m of [[inbound,{...reply,deliveryStatus:undefined},close],[inbound,reply,{...close,text:"Obrigado"}],[inbound,reply,close,{...close,id:"c",text:"Voltou a falhar",at:"2026-12-27T10:03:00Z"}]])assert.equal(report([c(m)]).proven,0);
 assert.equal(report([c([inbound,reply,close],{assignee:"human"})]).counts.human,1);
 assert.equal(report([c([inbound,{...reply,assistantDisposition:"handoff"},close])]).counts.human,1);
 assert.equal(report([c([inbound,{...reply,status:"unknown"},close])]).counts.deliveryReview,1);
 assert.equal(report([c([inbound,reply,close],{optOut:true})]).denominator,0);
});
test("physical account, tenant and duplicate protections; partial scan never has percentage",()=>{
 const another=c([inbound,{...reply,origin:{...origin,instance:"different"}},close],{phone:"5517999990011"});
 const wrong=c(undefined,{companyId:"other",phone:"5517999990012"});
 const r=report([c(),another,wrong]);
 assert.equal(r.counts.total,2);assert.equal(r.counts.unverified,1);assert.equal(r.denominator,2);assert.equal(r.observedPercent,50);
 assert.equal(report([c(),c()]).proven,0);assert.equal(report([c()],true).observedPercent,null);
 assert.doesNotMatch(JSON.stringify(r),/551721222806|5517999990010|fixture-only|Resposta fictícia/);
 const extra=iaResolutionEvidence(companyId,[{channel:"2",items:[c()],partial:false},{channel:"3",items:[],partial:true}],null,1,now);
 assert.equal(extra.proven,1);assert.equal(extra.observedPercent,null);
});

test("additional booking evidence requires the original physical account on both ERP order and audit event",()=>{
 const offer="fixture-offer",orderId="OS-CHAT-"+offer;
 const order={id:orderId,customerId:"C1",source:"ProAR IA",autonomousOfferId:offer,autonomousOriginChannel:"2",autonomousOriginAccount:origin.accountNumber,autonomousOriginInstance:origin.instance,status:"Cliente confirmado",appointmentConfirmation:"Confirmado",createdAt:reply.at};
 const mark={id:"proar-ia-booking:"+offer,direction:"event",actor:"ProAR IA",origin,at:reply.at,text:"Agendamento confirmado"};
 const final={...reply,assistantReplyKey:"proar-ia:booked",text:"Agendamento "+orderId};
 const chat=c([inbound,mark,final],{orderId});
 const state={customers:[{id:"C1",phone:chat.phone,status:"Ativo"}],serviceOrders:[order],moduleRecords:{}};
 const calc=(st=state,ch=chat)=>iaResolutionEvidence(companyId,[{channel:"2",items:[ch],partial:false}],st,1,now);
 assert.equal(calc().counts.bookingVerified,1);
 assert.equal(calc({...state,serviceOrders:[{...order,autonomousOriginInstance:"other"}]}).counts.bookingVerified,0);
 assert.equal(calc(state,{...chat,messages:[inbound,{...mark,origin:{...origin,channel:"3"}},final]}).counts.bookingVerified,0);
});
