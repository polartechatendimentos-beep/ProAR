import test from "node:test";
import assert from "node:assert/strict";
import {reserveTechnicalDispatch,finishTechnicalDispatch,technicalDispatchMessageId} from "../lib/proar-technical-dispatch-history.ts";
import {technicalChatOwnerKey} from "../lib/proar-technical-chat-owner.ts";
const companyId="fixture",customer="5511999990160",staff="5511999990161",origin={channel:"2",instance:"test-original",accountNumber:"5511999990162"},reference="ABCDE1234567",secret="fixture-secret",now=Date.parse("2026-12-26T23:00:00Z"),at=new Date(now).toISOString(),botId="local:event",requestId="a".repeat(64);
const record={companyId,reference,botId,revision:4,createdAt:now,state:{companyId,reference,customerPhone:customer,connection:origin,recipientPhones:[staff],ownerPhone:staff,expiresAt:now+600000,processed:["claim","draft","confirm"],pendingDispatch:{requestId,text:"Resposta fictícia",sourceEventId:"draft",confirmationEventId:"confirm",expiresAt:now+300000}}};
const settings={companyId,botEnabled:true,profile:{technicalHandoffAlerts:true,technicalRecipients:[{name:"Técnico",phone:staff}]}};
const chat={companyId,phone:customer,channelId:"2",name:"Teste",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:true,optOut:false,assistantHandoffAt:at,revision:5,requests:[],updatedAt:at,technicalRelayOwner:{reference,ownerKey:technicalChatOwnerKey(companyId,reference,staff,secret),name:"Técnico",botId,handoffAt:at,claimedAt:now,expiresAt:now+600000},messages:[{id:"event",direction:"in",origin,at,text:"Sintoma"},{id:botId,direction:"out",actor:"local-assistant",assistantDisposition:"handoff",origin,at,text:"Encaminhar"}]};
const reserve=(original=chat,source=origin,instant=now,conf=settings)=>reserveTechnicalDispatch(original,record,conf,source,secret,instant);
test("confirmed response reserves exactly one pending row of the original conversation, with no provider side effect",()=>{
 const r=reserve();assert.equal(r.status,"reserved");assert.equal(r.chat.messages.length,3);const message=r.chat.messages.at(-1);assert.equal(message.id,technicalDispatchMessageId(requestId));assert.equal(message.status,"processing");assert.equal(message.origin.accountNumber,origin.accountNumber);assert.equal(message.actor,"technical-relay");
 assert.equal(reserve(r.chat).status,"already_reserved");assert.equal(reserve(r.chat).chat.messages.length,3);
});
test("blocks wrong sender, wrong tenant, expiry, revoked staff, Central takeover and opt-out",()=>{
 for(const v of [reserve({...chat,phone:"5511999990188"}),reserve({...chat,companyId:"other"}),reserve({...chat,assignee:"central"}),reserve({...chat,optOut:true}),reserve(chat,{...origin,channel:"principal"}),reserve(chat,origin,now+300001),reserve(chat,origin,now,{...settings,profile:{...settings.profile,technicalHandoffAlerts:false}})])assert.equal(v.status,"blocked");
});
test("accepted records only provider acceptance, reconciles exact echo without duplicate, preserves delivery if present",()=>{
 const r=reserve().chat,echo={id:"provider-id",direction:"out",actor:"WhatsApp",providerMessageId:"provider-id",origin,at,text:"Resposta fictícia",deliveryStatus:"delivered"};
 const result=finishTechnicalDispatch({...r,messages:[...r.messages,echo]},record,{status:"accepted",messageId:"provider-id"},now+100);
 assert.equal(result.messages.length,3);assert.equal(result.messages.at(-1).status,"accepted");assert.equal(result.messages.at(-1).providerMessageId,"provider-id");assert.equal(result.messages.at(-1).deliveryStatus,"delivered");
 const noReceipt=finishTechnicalDispatch(r,record,{status:"accepted",messageId:"provider-id"},now+100);
 assert.equal(noReceipt.messages.at(-1).deliveryStatus,undefined);
 assert.equal(finishTechnicalDispatch(r,record,{status:"accepted",messageId:""},now+100),null);
});
test("ambiguous provider echo stays unchanged; timeout and duplicate remain unknown and not retryable",()=>{
 const r=reserve().chat,echo={id:"provider-id",direction:"out",origin:{...origin,instance:"other"},at,text:"Other"};
 assert.equal(finishTechnicalDispatch({...r,messages:[...r.messages,echo]},record,{status:"accepted",messageId:"provider-id"},now+100),null);
 for(const status of ["unknown","duplicate"]){const result=finishTechnicalDispatch(r,record,{status},now+100);assert.equal(result.messages.at(-1).status,"unknown");assert.equal(reserve(result).status,"already_reserved");assert.equal(finishTechnicalDispatch(result,record,{status:"accepted",messageId:"p"},now+200),null);}
});
