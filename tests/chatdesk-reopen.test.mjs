import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {classifyClosedChatInbound,recordChatInbound,reopenChatForInbound} from "../lib/chatdesk-reopen.ts";
import {applyChatCommand,localTriage,chatQueueSummary} from "../lib/chatdesk-local.ts";
import {parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery} from "../lib/chatdesk-events.ts";

const phone="5517999990000",instance="sintetica";
const now=Math.floor(Date.now()/1000)*1000;
const at=seconds=>new Date(now+seconds*1000).toISOString();
const actor={username:"responsavel",displayName:"Responsável",role:"Operador",canWrite:true,admin:true,sectors:[],writeSectors:[]};
function original(){return {companyId:"syntetica",phone,name:"Cliente fictício",stage:"Em atendimento",assignee:actor.username,sector:"Técnico",botPaused:true,optOut:false,orderId:"OS-FICTICIA",revision:1,requests:[],intake:{service:"Higienização",updatedAt:at(-800),pending:[]},updatedAt:at(-1000),messages:[{id:"ORIGINAL",direction:"in",text:"Manutenção anterior",at:at(-800)}]};}
const close=(input,offset)=>applyChatCommand(input,actor,{requestId:"00000000-0000-4000-a000-000000000001",action:"stage",stage:"Concluído"},at(offset)).chat;

test("fechamento usa evento explícito, não atualizações da conversa",()=>{
 const closed=close(original(),-500);
 assert.equal(closed.lastClosedAt,at(-500));
 assert.equal(classifyClosedChatInbound({...closed,updatedAt:at(-1)},at(-100),now),"reopen");
 assert.equal(classifyClosedChatInbound(closed,at(-500),now),"historical");
 assert.equal(classifyClosedChatInbound(closed,at(-501),now),"historical");
 assert.equal(classifyClosedChatInbound(closed,at(-301),now),"historical");
 assert.equal(classifyClosedChatInbound(closed,at(1),now),"historical");
 const legacy={...closed,lastClosedAt:undefined};
 assert.equal(classifyClosedChatInbound(legacy,at(-100),now),"reopen");
 assert.equal(classifyClosedChatInbound({...legacy,messages:original().messages},at(-100),now),"historical");
 assert.equal(classifyClosedChatInbound({...closed,lastClosedAt:"inválido"},at(-100),now),"historical");
});

for(const channel of ["principal","2"])test(`canal ${channel}: registros antigos preservam resolução; novo contato mantém responsável, ficha, OS e histórico`,async()=>{
 const path=channel==="principal"?"../app/api/whatsapp/web/events/[companyId]/route.ts":"../app/api/whatsapp/channels/events/[companyId]/[channel]/route.ts";
 const source=stripTypeScriptTypes(await readFile(new URL(path,import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const submitted=close(original(),-500);let current=channel==="principal"?submitted:{...submitted,channelId:channel};let pushes=[],agenda=[],callbacks=[];
 const POST=runInNewContext(source+"\nPOST",{
  NextResponse:{json:(body,init)=>({body,status:init?.status||200})},structuredClone,
  process:{env:{}},after:callback=>callbacks.push(callback),notifyInboxInbound:async(_id,events)=>pushes.push(...events.map(e=>e.id)),
  validChatWebhookToken:()=>true,requiredSecret:()=>'',assertActiveWhatsAppCompany:async()=>{},
  evolutionConnection:async()=>({config:{instance}}),extraEvolutionConfig:()=>({instance}),
  additionalChannel:value=>value,additionalChannelScope:(company,chan)=>`${company}:${chan}`,
  readChannelProfile:async()=>({department:"Financeiro"}),chatSettings:async()=>({botEnabled:true}),
  configuredChatDepartment:()=> "Financeiro",localTriage,isMarketingRefusal:()=>false,
  parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery,
  classifyClosedChatInbound,recordChatInbound,reopenChatForInbound,
  recordAppointmentReply:async(_company,event)=>{agenda.push(event.id);return false;},
  changeChat:async(company,to,mutate,scope)=>{assert.equal(company,"syntetica");assert.equal(to,phone);assert.equal(scope,channel==="principal"?undefined:channel);const next=mutate(current);if(next)current=next;return {chat:current,changed:Boolean(next)};},
  dispatchEvolutionJob:async()=>assert.fail("Não deve enviar enquanto há responsável"),
 });
 async function event(id,offset,fromMe=false){
  const body={event:"MESSAGES_UPSERT",instance,data:{key:{id,fromMe,remoteJid:phone+"@s.whatsapp.net"},messageTimestamp:now/1000+offset,message:{conversation:"Boleto"}}};
  const result=await POST({headers:new Headers(),text:async()=>JSON.stringify(body)},{params:Promise.resolve({companyId:"syntetica",channel})});
  for(const cb of callbacks.splice(0))await cb();
  assert.equal(result.status,200);
 }
 await event("PRE-CLOSE",-501);await event("LATE",-350);await event("LATE",-350);await event("OUTGOING",-250,true);
 assert.equal(current.stage,"Concluído");assert.equal(current.messages.filter(m=>m.id==="LATE").length,1);
 assert.equal(current.messages.find(m=>m.id==="OUTGOING")?.historicalInbound,undefined);
 assert.equal(current.messages.find(m=>m.id==="PRE-CLOSE").historicalInbound,true);
 assert.equal(current.messages.find(m=>m.id==="LATE").historicalInbound,true);
 assert.deepEqual(agenda,[]);assert.deepEqual(pushes,[]);
 await event("CUSTOMER-NOW",-30);await event("LATE",-350);await event("LATE-PRE-CLOSE",-550);
 assert.equal(current.stage,"Em atendimento");assert.equal(current.assignee,actor.username);
 assert.equal(current.sector,"Técnico");assert.equal(current.orderId,"OS-FICTICIA");
 assert.deepEqual(current.intake,submitted.intake);assert.equal(current.botPaused,true);
 const queue=chatQueueSummary(current);
 assert.equal(queue.queueActivity.incoming.id,"CUSTOMER-NOW");
 assert.equal(queue.queueActivity.unansweredSince,at(-30));
 if(channel==="principal"){assert.deepEqual(agenda,["CUSTOMER-NOW"]);assert.deepEqual(pushes,["CUSTOMER-NOW"]);}
 else {assert.deepEqual(agenda,[]);assert.deepEqual(pushes,[]);}
});
