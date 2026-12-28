import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {additionalChannel,additionalChannelScope} from "../lib/whatsapp-channel-identity.ts";
import {chatWebhookToken,validChatWebhookToken,parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery,unresolvedEvolutionMessages} from "../lib/chatdesk-events.ts";
import {parseEvolutionReactions} from "../lib/chatdesk-events.ts";
import {originMatchesChat} from "../lib/whatsapp-account-origin.ts";
import {applyChatDeliveryReceipt} from "../lib/chatdesk-delivery.ts";
import {localTriage} from "../lib/chatdesk-local.ts";
import {attachInboundCustomerMatch,inboundMatchTarget,matchInboundCustomer} from "../lib/proar-inbound-customer.ts";
import {isDedicatedProspectNumber} from "../lib/proar-whatsapp-purpose.ts";
import {prospectFolderReply} from "../lib/chatdesk-prospect-reply.ts";
import {isMarketingRefusal} from "../lib/chatdesk-marketing-consent.ts";
test("same customer and message id on two channels stay isolated, including a re-pair and ambiguous outgoing event",async()=>{
 const company="fixture",phone="5517999990000",secret="fixture-secret".repeat(4);
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/whatsapp/channels/events/[companyId]/[channel]/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const store=new Map(),held=[],env={},scheduled=[],commands=[];let owner="5517111111111";
 const lookupSource=stripTypeScriptTypes(await readFile(new URL("../lib/proar-inbound-customer-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const refreshInboundCustomerMatch=runInNewContext(lookupSource+"\nrefreshInboundCustomerMatch",{
  attachInboundCustomerMatch,inboundMatchTarget,matchInboundCustomer,Date,
  loadAutonomousState:async(id)=>{assert.equal(id,company);return {state:{customers:[{id:"CLI-FIXTURE",phone,status:"Ativo"}],serviceOrders:[{id:"OS-FIXTURE",customerId:"CLI-FIXTURE",status:"Agendada"}]}};},
  changeChat:async(id,to,fn,ch)=>{assert.equal(id,company);const key=ch+":"+to,prior=store.get(key)||null,next=fn(prior);if(next)store.set(key,next);return {chat:next||prior,changed:Boolean(next)};},
 });
 const process=runInNewContext(source+"\nPOST",{process:{env},after:fn=>scheduled.push(fn),handleTechnicalInbound:async event=>commands.push(event),NextResponse:{json:(body,opts)=>({body,status:opts.status})},refreshInboundCustomerMatch,additionalChannel,additionalChannelScope,validChatWebhookToken,parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery,unresolvedEvolutionMessages,parseEvolutionReactions,
  requireSecret:()=>secret,requiredSecret:()=>secret,assertActiveWhatsAppCompany:async id=>assert.equal(id,company),extraEvolutionConfig:(_,ch)=>({instance:"instance-"+ch}),
  originMatchesChat,verifiedWhatsAppOrigin:async(config,channel)=>({instance:config.instance,channel,accountNumber:owner}),
  preserveUnresolvedMessages:async(c,channel,instance,events)=>held.push(...events.map(event=>({c,channel,instance,event}))),
  readChannelProfile:async()=>({department:"Geral"}),isDedicatedProspectNumber,prospectFolderReply,recordProspectFolderReply:async()=>{throw Error("Unexpected prospect CRM write.");},localTriage,isMarketingRefusal,applyChatDeliveryReceipt,structuredClone,
  changeChat:async(c,to,fn,ch)=>{assert.equal(c,company);const key=ch+":"+to,prior=store.get(key)||null,next=fn(prior);if(next)store.set(key,next);return {chat:next||prior,changed:Boolean(next)};}
 });
 const send=async(ch,body,tokenCh=ch)=>process({headers:new Headers({"x-proar-webhook-secret":chatWebhookToken(additionalChannelScope(company,tokenCh),secret)}),text:async()=>JSON.stringify(body)},{params:Promise.resolve({companyId:company,channel:ch})});
 const event=(ch,text,key={})=>({instance:"instance-"+ch,event:"messages.upsert",data:{key:{remoteJid:phone+"@s.whatsapp.net",fromMe:false,id:"same-id",...key},message:{conversation:text},messageTimestamp:Math.floor(Date.now()/1000)-1}});
 assert.equal((await send("2",event("3","wrong"))).status,403);
 assert.equal((await send("3",event("3","wrong token"),"2")).status,401);
 assert.equal((await send("2",event("2","A"))).body.received,1);
 owner="5517222222222";
 assert.equal((await send("3",event("3","B"))).body.received,1);
 assert.equal(store.get("2:"+phone).messages[0].text,"A");assert.equal(store.get("3:"+phone).messages[0].text,"B");
 assert.equal(store.get("2:"+phone).messages[0].origin.accountNumber,"5517111111111");
 assert.equal(store.get("3:"+phone).messages[0].origin.accountNumber,"5517222222222");
 assert.equal(store.get("2:"+phone).inboundCustomerMatch.accountNumber,"5517111111111");
 assert.equal(store.get("3:"+phone).inboundCustomerMatch.accountNumber,"5517222222222");
 assert.equal(store.get("2:"+phone).inboundCustomerMatch.customerId,"CLI-FIXTURE");
 assert.equal(store.get("3:"+phone).inboundCustomerMatch.customerId,"CLI-FIXTURE");
 assert.equal(store.get("2:"+phone).inboundCustomerMatch.orders.openCount,1);
 assert.equal(store.get("3:"+phone).inboundCustomerMatch.orders.openCount,1);
 assert.equal((await send("2",event("2","wrong new account",{id:"new"}))).body.held,1);
 assert.equal(store.get("2:"+phone).messages.length,1);
 assert.equal((await send("3",event("3","not attributed",{id:"lid",remoteJid:"123456789@lid",fromMe:true,senderPn:"5517222222222@s.whatsapp.net"}))).body.held,1);
 assert.equal(store.get("3:"+phone).messages.length,1);assert.equal(held.length,2);assert.equal(scheduled.length,0);
 env.PROAR_TECHNICAL_RELAY_ENABLED="true";
 assert.equal((await send("3",event("3","ASSUMIR ABCDEF123456",{id:"command"}))).body.received,1);
 assert.equal(scheduled.length,1);await scheduled[0]();assert.equal(commands[0].origin.accountNumber,owner);assert.equal(commands[0].origin.channel,"3");assert.equal(commands[0].companyId,company);
});
test("quarantine persists one scoped record per event, never raw provider data",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/chatdesk-unresolved-inbox.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const ids=new Map();
 const store=runInNewContext(source+"\n({preserveUnresolvedMessages,unresolvedMessageSummary,unresolvedMessageKey})",{
  createHash,encodeURIComponent,Date,JSON,chatDb:async()=>({url:"https://db.fixture",key:"secret"}),tenantHeaders:()=>({}),databaseFetch:async(url,opts)=>{
   if(opts.method==="POST"){for(const row of JSON.parse(opts.body))if(!ids.has(row.id))ids.set(row.id,row.payload);return Response.json([]);}
   const prefix=new URL(url).searchParams.get("id").slice(5,-1);return Response.json([...ids.keys()].filter(x=>x.startsWith(prefix)).map(id=>({id})));
  }
 });
 const message={id:"x",remote:"123@lid",direction:"in",at:new Date().toISOString(),text:"fixture"};
 await store.preserveUnresolvedMessages("a","2","one",[message]);await store.preserveUnresolvedMessages("a","2","one",[message]);await store.preserveUnresolvedMessages("a","3","two",[message]);await store.preserveUnresolvedMessages("b","2","one",[message]);
 assert.equal(ids.size,3);
 assert.equal((await store.unresolvedMessageSummary("a","2")).count,1);
 assert.equal((await store.unresolvedMessageSummary("a","principal")).count,0);
 assert.equal((await store.unresolvedMessageSummary("b","2")).count,1);
});
