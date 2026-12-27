import test from "node:test";
import assert from "node:assert/strict";
import {claimTechnicalChat,technicalChatOwnerKey} from "../lib/proar-technical-chat-owner.ts";
import {activeTechnicalChatOwner,centralTechnicalActionBlocked} from "../lib/proar-technical-chat-owner-state.ts";
import {applyChatCommand,handoffSupplementPlan} from "../lib/chatdesk-local.ts";
const companyId="simulated",phone="5511999990010",staffA="5511999990011",staffB="5511999990012",origin={channel:"2",instance:"fixture",accountNumber:"5511999990013"},now=Date.parse("2026-12-26T20:00:00Z"),at=new Date(now).toISOString(),reference="ABCDEF123456",botId="local:event",secret="synthetic-secret";
const settings={companyId,botEnabled:true,profile:{technicalHandoffAlerts:true,technicalRecipients:[{name:"Técnico A",phone:staffA},{name:"Técnico B",phone:staffB}]}};
const original={companyId,phone,channelId:"2",name:"Fictício",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:true,optOut:false,assistantHandoffAt:at,revision:1,requests:[],updatedAt:at,messages:[{id:"event",direction:"in",origin,at,text:"Dados fictícios"},{id:botId,direction:"out",actor:"local-assistant",assistantDisposition:"handoff",origin,at,text:"Encaminhar"}]};
const record={companyId,reference,botId,createdAt:now,revision:1,state:{companyId,reference,connection:origin,customerPhone:phone,recipientPhones:[staffA,staffB],expiresAt:now+3600_000,processed:[]}};
const claim=(chat,person=staffA,config=settings,source=origin,instant=now)=>claimTechnicalChat(chat,config,record,source,person,secret,instant);
test("first phone owns original chat without fictitious Central username; repeat is idempotent",()=>{
 const first=claim(original);assert.ok(first);assert.equal(first.assignee,"");assert.equal(first.technicalRelayOwner.name,"Técnico A");assert.equal(first.technicalRelayOwner.ownerKey,technicalChatOwnerKey(companyId,reference,staffA,secret));assert.doesNotMatch(JSON.stringify(first.technicalRelayOwner),new RegExp(staffA));
 assert.equal(claim(first,staffB),null);assert.equal(claim(first,staffA),first);
});
test("Central assignment, changed account, removed staff and opt-out block the reservation",()=>{
 for(const chat of [{...original,assignee:"central"},{...original,optOut:true},{...original,companyId:"other"},{...original,channelId:"3"},{...original,assistantHandoffAt:new Date(now+1000).toISOString()}])assert.equal(claim(chat),null);
 assert.equal(claim(original,staffA,settings,{...origin,accountNumber:"5511999990100"}),null);
 assert.equal(claim(original,staffA,{...settings,profile:{...settings.profile,technicalRecipients:[{name:"B",phone:staffB}]}}),null);
 assert.equal(claim(original,staffA,settings,origin,record.state.expiresAt),null);
});
test("Central cannot assign, send, transfer or resume assistant while technician holds the exact handoff",()=>{
 const first=claim(original),actor={username:"admin",displayName:"Central",role:"Administrador",sectors:["Técnico"],writeSectors:["Técnico"],canWrite:true,admin:true};
 for(const action of ["claim","assign","transfer","stage","bot","send","markAnswered","consent"]){
  assert.equal(centralTechnicalActionBlocked(first,action,now),true);
  assert.throws(()=>applyChatCommand(first,actor,{requestId:"12345678-1234-1234-1234-123456789abc",action,text:"Teste"},at),/responsável técnico/);
 }
 assert.equal(centralTechnicalActionBlocked(first,"note",now),false);
 assert.equal(centralTechnicalActionBlocked(first,"readChat",now),false);
 assert.equal(activeTechnicalChatOwner(first,record.state.expiresAt),null);
 assert.equal(activeTechnicalChatOwner({...first,assistantHandoffAt:new Date(now+1000).toISOString()},now+1000),null);
 const newer={...first,messages:[...first.messages,{id:"new",direction:"in",origin,at:new Date(now+1000).toISOString(),text:"Outra informação"}]};
 assert.equal(handoffSupplementPlan(newer,"new",now+1000),null);
});
