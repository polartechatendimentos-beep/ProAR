import test from "node:test";
import assert from "node:assert/strict";
import {actionableMessage,localMessageAction,validateRemoteAction,verifiedProviderKey,providerMutationAccepted,applyProviderReaction} from "../lib/whatsapp-message-actions.ts";
import {parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionReactions} from "../lib/chatdesk-events.ts";
const phone="5517999991111",instance="number-two",now=Date.now(),at=new Date(Math.floor(now/1000)*1000).toISOString(),origin={channel:"2",instance,accountNumber:"5517996736274"}, actor={username:"tester"};
const message={id:"same-provider-id",direction:"out",text:"Original",at,origin};
const chat={companyId:"fixture",channelId:"2",phone,messages:[message],requests:[],updatedAt:at,optOut:false};
const config={instance,base:new URL("https://provider.example/"),key:"fixture"};
test("hide and restore are reversible, no mutation of original text or queue state",()=>{
 const hidden=localMessageAction(chat,actor,message.id,"out","hide","operation-1",at);
 assert.equal(hidden.messages[0].hiddenLocally.by,"tester");assert.equal(hidden.messages[0].text,"Original");
 assert.equal(hidden.updatedAt,chat.updatedAt);assert.equal(chat.messages[0].hiddenLocally,undefined);
 assert.equal(localMessageAction(hidden,actor,message.id,"out","hide","operation-1",at),null);
 assert.equal(localMessageAction(hidden,actor,message.id,"out","restore","operation-2",at).messages[0].hiddenLocally,undefined);
 assert.equal(actionableMessage(chat,message.id,"in"),undefined);
});
test("remote edit/delete fail closed before provider certification and never use another account or received message",()=>{
 for(const action of ["deleteEveryone","edit"])assert.throws(()=>validateRemoteAction(message,action,origin.accountNumber,instance,"2",now,false),/homologação/);
 assert.throws(()=>validateRemoteAction(message,"react","551721222806",instance,"2",now,true),/Origem/);
 assert.throws(()=>validateRemoteAction({...message,direction:"in"},"deleteEveryone",origin.accountNumber,instance,"2",now,true),/Apenas/);
 validateRemoteAction(message,"react",origin.accountNumber,instance,"2",now,false);
});
test("provider key requires unique matching direction, phone and timestamp",async()=>{
 const row={key:{id:message.id,remoteJid:phone+"@s.whatsapp.net",fromMe:true},messageTimestamp:Date.parse(at)/1000,message:{conversation:"Original"}};
 const f=rows=>async()=>Response.json({messages:{total:rows.length,records:rows}});
 assert.deepEqual(await verifiedProviderKey(config,phone,message,f([row])),row.key);
 await assert.rejects(verifiedProviderKey(config,phone,message,f([row,row])));
 await assert.rejects(verifiedProviderKey(config,phone,message,f([{...row,key:{...row.key,remoteJid:"5517988881111@s.whatsapp.net"}}])));
 assert.equal(providerMutationAccepted("deleteEveryone",row.key,{key:{id:"protocol",remoteJid:row.key.remoteJid,fromMe:true},message:{protocolMessage:{key:row.key}}}),true);
 assert.equal(providerMutationAccepted("deleteEveryone",row.key,{success:true}),false);
});
test("reaction never becomes a new message or changes the queue; source exact and removal supported",()=>{
 const target={id:message.id,remoteJid:phone+"@s.whatsapp.net",fromMe:true};
 const event={instance,event:"MESSAGES_UPSERT",data:{key:{id:"reaction-1",remoteJid:target.remoteJid,fromMe:false},messageTimestamp:Date.parse(at)/1000,message:{reactionMessage:{key:target,text:"👍"}}}};
 assert.equal(parseEvolutionInbound(event,instance).length,0);assert.equal(parseEvolutionOutbound(event,instance).length,0);
 const reaction=parseEvolutionReactions(event,instance)[0];assert.equal(reaction.targetId,message.id);
 const next=applyProviderReaction(chat,reaction,origin);assert.equal(next.messages[0].customerReaction,"👍");assert.equal(next.updatedAt,chat.updatedAt);assert.equal(next.messages.length,1);
 assert.equal(applyProviderReaction(chat,reaction,{...origin,accountNumber:"551721222806"}),null);
 assert.equal(applyProviderReaction({...chat,messages:[{...message,origin:undefined}]},reaction,origin),null);
 assert.equal(applyProviderReaction(next,reaction,origin),null);
 assert.equal(applyProviderReaction(next,{...reaction,reaction:"",at:new Date(Date.parse(at)+1000).toISOString()},origin).messages[0].customerReaction,undefined);
});
