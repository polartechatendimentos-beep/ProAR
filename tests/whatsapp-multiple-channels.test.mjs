import assert from "node:assert/strict";
import {additionalChannel,additionalChannelScope,channelChatPrefix,additionalWhatsAppChannels} from "../lib/whatsapp-channel-identity.ts";
import {evolutionTenantIdentity} from "../lib/evolution-identity.ts";
import {chatWebhookToken,validChatWebhookToken,parseEvolutionInbound} from "../lib/chatdesk-events.ts";

const company="company-a",other="company-b",secret="unit-test-secret-".repeat(3),phone="5517999990000";
assert.deepEqual(additionalWhatsAppChannels,["2","3","4"]);
for(const invalid of ["1","5","../2","",2,null,undefined])assert.throws(()=>additionalChannel(invalid));
const scopes=additionalWhatsAppChannels.map(channel=>additionalChannelScope(company,channel));
assert.equal(new Set(scopes).size,3);
assert.notEqual(scopes[0],additionalChannelScope(other,"2"));
assert.notEqual(additionalChannelScope("a:2","3"),additionalChannelScope("a","2"));
const keys=additionalWhatsAppChannels.map(channel=>channelChatPrefix(company,channel)+phone);
assert.equal(new Set(keys).size,3);
assert.ok(keys.every(key=>key.startsWith("chatdesk-channel:")&&!key.startsWith("chatdesk:")));
assert.notEqual(keys[0],channelChatPrefix(other,"2")+phone);
const primary=evolutionTenantIdentity(company,secret),secondary=scopes.map(scope=>evolutionTenantIdentity(scope,secret));
assert.equal(new Set([primary,...secondary].map(item=>item.instance)).size,4);
assert.equal(new Set([primary,...secondary].map(item=>item.key)).size,4);
const token=chatWebhookToken(scopes[0],secret);
assert.ok(validChatWebhookToken(scopes[0],secret,token));
assert.equal(validChatWebhookToken(scopes[1],secret,token),false);
assert.equal(validChatWebhookToken(company,secret,token),false);
assert.equal(validChatWebhookToken(additionalChannelScope(other,"2"),secret,token),false);
const event={instance:secondary[0].instance,event:"MESSAGES_UPSERT",data:{key:{fromMe:false,id:"synthetic-message",remoteJid:phone+"@s.whatsapp.net"},messageTimestamp:Math.floor(Date.now()/1000),message:{conversation:"Teste de atendimento"}}};
assert.equal(parseEvolutionInbound(event,secondary[0].instance).length,1);
assert.equal(parseEvolutionInbound(event,secondary[1].instance).length,0);
assert.equal(parseEvolutionInbound(event,primary.instance).length,0);
console.log("WhatsApp: isolamento de empresa, canal, instância, token e evento validado.");

import {defaultChannelProfile,validateChannelProfile} from "../lib/whatsapp-channel-profile.ts";
assert.deepEqual(defaultChannelProfile("2"),{channelId:"2",name:"WhatsApp 2",department:"Geral",revision:0});
assert.deepEqual(validateChannelProfile({channelId:"4",name:"  Atendimento   comercial  ",department:"Comercial",revision:2},"2"),{channelId:"2",name:"Atendimento comercial",department:"Comercial",revision:2});
for(const invalid of [{name:"",department:"Geral",revision:0},{name:"Comercial",department:"Outro",revision:0},{name:"Comercial",department:"Comercial",revision:-1},{name:"Comercial",department:"Comercial",revision:"0"},{name:"a".repeat(61),department:"Geral",revision:0}])assert.throws(()=>validateChannelProfile(invalid,"2"));

import {mergeWhatsAppRows,multiWhatsAppKey} from "../lib/whatsapp-multi-inbox.ts";
const contact={phone:"5517999990000",name:"Cliente",updatedAt:"2026-12-14T12:00:00Z"};
const rows=mergeWhatsAppRows([
 {channel:"principal",items:[contact,{...contact,channelId:"2"}]},
 {channel:"2",items:[{...contact,channelId:"2"},{...contact,channelId:"2",updatedAt:"2026-12-14T13:00:00Z"},{...contact,channelId:"3"}]},
 {channel:"3",items:[{...contact,channelId:"3"}]}
]);
assert.equal(rows.length,3);
assert.equal(multiWhatsAppKey(rows[0]),"2:"+contact.phone);
assert.equal(new Set(rows.map(multiWhatsAppKey)).size,3);
assert.ok(rows.some(row=>row.channel==="principal"));
assert.ok(rows.some(row=>row.channel==="3"));

import {confirmedWhatsAppOwner,originMatchesChat,verifiedWhatsAppOrigin} from "../lib/whatsapp-account-origin.ts";
const own="5517111111111",otherOwn="5517222222222",inst="test-instance";
assert.equal(confirmedWhatsAppOwner([{name:inst,ownerJid:own+":12@s.whatsapp.net",connectionStatus:"open"}],inst),own);
assert.equal(confirmedWhatsAppOwner([{name:"another",ownerJid:own+"@s.whatsapp.net"}],inst),undefined);
assert.equal(confirmedWhatsAppOwner([{name:inst,ownerJid:own+"@lid"}],inst),undefined);
assert.equal(confirmedWhatsAppOwner([{name:inst,ownerJid:own+"@s.whatsapp.net",connectionStatus:"close"}],inst),undefined);
const origin={channel:"2",instance:inst,accountNumber:own};
const chat={...contact,channelId:"2",messages:[{id:"m",origin}]};
assert.equal(originMatchesChat(chat,origin),true);
assert.equal(originMatchesChat(chat,{...origin,accountNumber:otherOwn}),false);
assert.equal(originMatchesChat(chat,{...origin,accountNumber:undefined}),false);
assert.equal(originMatchesChat(chat,{...origin,channel:"3"}),false);
assert.equal(originMatchesChat({...chat,messages:[]},origin),true);
const requested=await verifiedWhatsAppOrigin({base:new URL("https://example.invalid/"),key:"scoped",instance:inst},"2",async(url,opts)=>{
 assert.equal(url.searchParams.get("instanceName"),inst);assert.equal(opts.headers.apikey,"scoped");
 return Response.json([{name:inst,ownerJid:own+"@s.whatsapp.net",connectionStatus:"open",token:"not-exposed"}]);
});
assert.deepEqual(requested,origin);
