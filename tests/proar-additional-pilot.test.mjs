import test from "node:test";
import assert from "node:assert/strict";
import {defaultChannelProfile,validateChannelProfile,pinnedChannelPilot} from "../lib/whatsapp-channel-profile.ts";
const now=Date.parse("2026-12-27T12:00:00Z"),at=new Date(now-1000).toISOString(),activatedAt=new Date(now-10000).toISOString();
const origin={channel:"2",instance:"fixture",accountNumber:"551721222806"},phone="5517999990000",settings={botEnabled:true,botActivatedAt:activatedAt,botTestPhone:phone};
const base=defaultChannelProfile("2"),pilot={...base,assistantPilot:{accountNumber:origin.accountNumber,instance:origin.instance,activatedAt}};
test("default off; exact account and instance, tenant test recipient and activation are required",()=>{
 const allowed=(profile=pilot,source=origin,conf=settings,to=phone,event=at,enabled=true)=>pinnedChannelPilot(profile,source,conf,to,event,enabled,now);
 assert.equal(allowed(),true);
 for(const result of [allowed(base),allowed(pilot,{...origin,channel:"3"}),allowed(pilot,{...origin,instance:"other"}),allowed(pilot,{...origin,accountNumber:"5517999999999"}),allowed(pilot,origin,{...settings,botEnabled:false}),allowed(pilot,origin,{...settings,botTestPhone:undefined}),allowed(pilot,origin,{...settings,botActivatedAt:undefined}),allowed(pilot,origin,settings,"5517999990001"),allowed(pilot,origin,settings,phone,activatedAt),allowed(pilot,origin,settings,phone,at,false)])assert.equal(result,false);
 assert.deepEqual(validateChannelProfile(base,"2"),base);
 assert.deepEqual(validateChannelProfile(pilot,"2"),pilot);
 assert.equal(validateChannelProfile({...pilot,assistantPilot:{...pilot.assistantPilot,accountNumber:"bad"}},"2").assistantPilot,undefined);
});

import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {originMatchesChat,hasLegacyWhatsAppHistory} from "../lib/whatsapp-account-origin.ts";
import {authorizeAutomaticDelivery,markAutomaticReplyBlocked} from "../lib/chatdesk-automatic-hold.ts";
import {completeChatSend} from "../lib/chatdesk-delivery.ts";
import {businessHoursNotice,chatQueuePriority} from "../lib/chatdesk-local.ts";
import {chatServiceLevel,validateServiceLevel} from "../lib/chatdesk-service-level.ts";
import {canReplyToNewInbound} from "../lib/chatdesk-events.ts";
const source=stripTypeScriptTypes(await readFile(new URL("../lib/proar-additional-pilot.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function fixture({blocked=false,wrongAccount=false,takeover=false,unknown=false,echo=false,enabled=true,holidayCallback=false}={}){
 const time=Date.now(),s={...settings,companyId:"fixture",revision:1,botActivatedAt:new Date(time-20000).toISOString()},p={...pilot,revision:1,assistantPilot:{...pilot.assistantPilot,activatedAt:new Date(time-10000).toISOString()}},event={id:"in",direction:"in",origin,at:new Date(time-2000).toISOString(),text:"Teste fictício"};
 let handoffs=0;
 if(holidayCallback){
  s.businessHours=Array.from({length:7},(_,day)=>({day,opens:"00:00",closes:"23:59"}));
  const date=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(time));
  s.serviceLevel=validateServiceLevel({calendar:{closedDates:[date]}});
  event.text="Pode me ligar?";
 }
 let chat={companyId:s.companyId,phone,channelId:"2",name:"Fixture",revision:1,messages:[event],botPaused:false,assignee:"",optOut:false,stage:"Novo contato",sector:"Geral"},sent=0,jobs=0;
 const changeChat=async(company,to,update,channel)=>{assert.equal(company,s.companyId);assert.equal(to,phone);assert.equal(channel,"2");const next=update(structuredClone(chat));if(next)chat={...next,revision:chat.revision+1};return {chat:structuredClone(chat),changed:Boolean(next)};};
 const fn=runInNewContext(source+"\nreplyOnAdditionalPilot",{
  process:{env:{PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED:enabled?"true":""}},Date,structuredClone,
  chatSettings:async()=>s,readChannelProfile:async()=>p,extraEvolutionConfig:()=>({instance:origin.instance}),verifiedWhatsAppOrigin:async()=>wrongAccount?{...origin,accountNumber:"5517999990001"}:origin,additionalChannel:x=>x,
  originMatchesChat,hasLegacyWhatsAppHistory,pinnedChannelPilot,canReplyToNewInbound,
  readChat:async()=>structuredClone(chat),changeChat,activeTechnicalChatOwner:()=>false,isTechnicalRecipient:()=>false,isMarketingRefusal:()=>false,isWhatsAppContactBlocked:async()=>blocked,
  localTriage:()=>({sector:"Geral"}),updateServiceIntake:()=>({}),businessHoursNotice,pilotReplyPlan:()=>({key:"fixture",reply:holidayCallback?"Vou encaminhar à equipe.":"Resposta fictícia",first:false,handoff:holidayCallback}),configuredChatGreeting:()=>"Assistente",configuredChatDepartment:(_,x)=>x,companyProfileFaq:()=>null,
  authorizeAutomaticDelivery,markAutomaticReplyBlocked,completeChatSend,
  dispatchVerifiedEvolutionJob:async(company,key,sender,to,text,guard)=>{jobs++;assert.equal(company,s.companyId);assert.equal(sender.accountNumber,origin.accountNumber);assert.equal(sender.channel,"2");assert.equal(to,phone);
    if(takeover)chat={...chat,assignee:"operador",botPaused:true,revision:chat.revision+1};
    if(!await guard())return {status:"blocked-context"};sent++;
    if(echo){const revision=chat.revision+1;chat={...chat,revision,botPaused:true,assistantEchoHold:{providerId:"provider",botId:"local:in",revision},messages:[...chat.messages,{id:"provider",direction:"out",origin,providerMessageId:"provider",deliveryStatus:"delivered",at:new Date().toISOString(),text}]};}
    return unknown?{status:"unknown"}:{status:"accepted",messageId:"provider"};
  },notifyTechnicalHandoff:async()=>{handoffs++;}
 });
 return {run:(id="in")=>fn(s.companyId,phone,id,origin),get:()=>({chat,sent,jobs,handoffs,settings:s}),newInbound:()=>{chat={...chat,messages:[...chat.messages,{...event,id:"in2",at:new Date().toISOString()}]};}};
}
test("extra pilot reserves one response, exact provider sender and no duplicate; unknown stays held",async()=>{
 const f=fixture();await f.run();await f.run();assert.equal(f.get().sent,1);assert.equal(f.get().jobs,1);assert.equal(f.get().chat.messages.at(-1).providerMessageId,"provider");
 const u=fixture({unknown:true});await u.run();u.newInbound();await u.run("in2");assert.equal(u.get().sent,1);assert.equal(u.get().chat.messages.find(m=>m.id==="local:in").status,"unknown");
});
test("default off, wrong physical account, opt-out and human takeover all block real transport",async()=>{
 for(const option of [{enabled:false},{wrongAccount:true},{blocked:true},{takeover:true}]){const f=fixture(option);await f.run();assert.equal(f.get().sent,0);}
});
test("only exact provider echo at unchanged revision merges and releases the temporary hold",async()=>{
 const f=fixture({echo:true});await f.run();const c=f.get().chat;assert.equal(c.botPaused,false);assert.equal(c.assistantEchoHold,undefined);assert.equal(c.messages.length,2);assert.equal(c.messages.at(-1).deliveryStatus,"delivered");
});

test("canal adicional: feriado, solicitação humana e aviso único preservam fila e SLA",async()=>{
 const f=fixture({holidayCallback:true});await f.run();await f.run();
 const {chat,sent,handoffs,settings:s}=f.get(),message=chat.messages.at(-1);
 assert.equal(sent,1);assert.equal(handoffs,1);assert.equal(chat.botPaused,true);
 assert.ok(message.hoursNoticeFor);assert.match(message.text,/fora do expediente/);assert.equal(message.assistantDisposition,"handoff");
 assert.equal(chatQueuePriority(chat,Date.now()).waiting,true);
 assert.equal(chatServiceLevel(chat,Date.now(),s.serviceLevel,s.businessHours).elapsedMinutes,0);
});
