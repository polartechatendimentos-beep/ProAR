import test from "node:test";
import assert from "node:assert/strict";
import {planRelationshipNotice,reserveRelationshipNotice,relationshipStillAllowed,finishRelationshipNotice} from "../lib/proar-relationship-pilot.ts";
import {publicServiceProjection} from "../lib/proar-service-tracking-proof.ts";
const now=new Date("2026-12-28T16:00:00Z"),t=new Date(now-3600000).toISOString(),complete=new Date(now-1800000).toISOString(),companyId="fixture",phone="5517999990000",origin={channel:"principal",instance:"fictional",accountNumber:"551721222806"},token="synthetic_tracking_token_1234";
const settings={companyId,botEnabled:true,botTestPhone:phone,botActivatedAt:new Date(now-86400000).toISOString(),autonomous:{enabled:true,relationshipNotifyEnabled:true},businessHours:[{day:1,opens:"08:00",closes:"18:00"}]};
const os={id:"OS1",customerId:"C1",client:"Fictício",service:"Limpeza",status:"Concluída",whatsappConsent:true,whatsappUpdatesEnabled:true,whatsappPhone:phone,npsEnabled:true,trackingToken:token,checkOutAt:complete,clientSignature:"fixture"};
const customer={id:"C1",phone,status:"Ativo"},state={_companyId:companyId,customers:[customer],serviceOrders:[os],moduleRecords:{}};
const chat={companyId,phone,orderId:"OS1",stage:"Em atendimento",messages:[{direction:"in",id:"i",origin,at:t,text:"Tudo bem"},{direction:"out",id:"link",origin,at:t,text:"Acompanhe a OS https://fixture.proar.online/os/"+token,status:"accepted",deliveryStatus:"delivered",providerMessageId:"fixture"}],optOut:false,assignee:"",botPaused:false};
test("NPS once with prior exact delivered link, current signed OS snapshot and unanswered survey",()=>{
 const evidence={slug:"fixture",tracking:{...publicServiceProjection(state,companyId,"OS1",token),revision:1},npsAnswers:[],budgets:[]};
 const n=planRelationshipNotice(state,settings,chat,origin,evidence,now);assert.equal(n.kind,"nps");assert.match(n.text,/0 a 10/);
 for(const patch of [{npsAnswers:[{companyId,orderId:"OS1",score:8,answeredAt:t}]},{npsAnswers:null},{tracking:{...evidence.tracking,status:"Agendada"}},{slug:"other"}])assert.equal(planRelationshipNotice(state,settings,chat,origin,{...evidence,...patch},now),null);
 const reserved=reserveRelationshipNotice(chat,n,now);assert.equal(relationshipStillAllowed(state,settings,reserved,n,evidence,now),true);
 assert.equal(relationshipStillAllowed(state,settings,{...reserved,optOut:true},n,evidence,now),false);
 const unknown=finishRelationshipNotice(reserved,n,"unknown");assert.equal(unknown.messages.at(-1).status,"unknown");assert.equal(planRelationshipNotice(state,settings,unknown,origin,evidence,now),null);
});
test("specific renewal opt-in can advise date but never renew and business/24h windows restrict sending",()=>{
 const c={id:"CT1",certameCustomerId:"C1",status:"Em vigência",date:"2026-01-01",endDate:"2027-01-10"};
 const s={...state,moduleRecords:{Certames:[c]}},e={slug:"fixture",budgets:[]},conversation={...chat,messages:[{...chat.messages[0],text:"AUTORIZO UM LEMBRETE DE RENOVAÇÃO DO CONTRATO CT1"},{...chat.messages[1],text:"Anotado."}]};
 const n=planRelationshipNotice(s,settings,conversation,origin,e,now);assert.equal(n.kind,"contract");assert.match(n.text,/Não foi feita renovação/);
 assert.equal(planRelationshipNotice(s,settings,chat,origin,e,now),null);
 assert.equal(planRelationshipNotice(s,{...settings,businessHours:[]},conversation,origin,e,now),null);
 assert.equal(planRelationshipNotice(s,settings,{...conversation,messages:[{...conversation.messages[0],at:new Date(now-25*3600000).toISOString()},conversation.messages[1]]},origin,e,now),null);
});
