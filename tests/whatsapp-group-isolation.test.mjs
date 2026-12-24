import test from "node:test";
import assert from "node:assert/strict";
import {parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery,unresolvedEvolutionMessages,parseEvolutionReactions} from "../lib/chatdesk-events.ts";
const phone="5517999990000@s.whatsapp.net",group="120363012345678901@g.us",at=Math.floor(Date.now()/1000),inst="general";
const payload=(key,extra={})=>({instance:inst,event:"MESSAGES_UPSERT",data:{key:{id:"group-event",fromMe:false,...key},messageTimestamp:at,message:{conversation:"Mensagem de grupo"},...extra}});
test("group sender's phone never becomes a private conversation",()=>{
 for(const e of [payload({remoteJid:group,participantAlt:phone,participantPn:phone,senderPn:phone}),payload({remoteJid:phone,remoteJidAlt:group}),payload({remoteJid:phone},{remoteJid:group}),payload({remoteJid:phone},{isGroup:true}),payload({remoteJid:phone},{groupJid:group}),payload({remoteJid:phone,remoteJidAlt:"status@broadcast"})]){
  assert.equal(parseEvolutionInbound(e,inst).length,0);
  assert.equal(unresolvedEvolutionMessages(e,inst).length,0);
  const out={...e,data:{...e.data,key:{...e.data.key,fromMe:true}}};
  assert.equal(parseEvolutionOutbound(out,inst).length,0);
 }
 const direct=payload({remoteJid:phone});
 assert.equal(parseEvolutionInbound(direct,inst)[0].phone,"5517999990000");
});
test("group receipts and reactions are not applied to a direct conversation",()=>{
 const e=payload({remoteJid:phone,remoteJidAlt:group,fromMe:true},{status:"DELIVERY_ACK"});
 assert.equal(parseEvolutionDelivery({...e,event:"MESSAGES_UPDATE"},inst).length,0);
 const reaction={...e,data:{...e.data,message:{reactionMessage:{key:{id:"target",remoteJid:phone,fromMe:false},text:"👍"}}}};
 assert.equal(parseEvolutionReactions(reaction,inst).length,0);
});

import {findLegacyGroupEvidence} from "../lib/whatsapp-history-media.ts";
test("legacy evidence requires an exact group message and verified participant/instant",async()=>{
 const config={instance:inst,base:new URL("https://provider.example/"),key:"test"};
 const message={id:"old",direction:"in",at:new Date(at*1000).toISOString(),text:"Antiga"};
 const row={key:{id:"old",remoteJid:group,participantAlt:phone,fromMe:false},messageTimestamp:at,message:{conversation:"Antiga"}};
 const fake=(record)=>async()=>Response.json({messages:{total:1,records:[record]}});
 assert.deepEqual(await findLegacyGroupEvidence(config,phone.split("@")[0],message,fake(row)),{id:"old",groupId:group});
 assert.equal(await findLegacyGroupEvidence(config,phone.split("@")[0],message,fake({...row,key:{...row.key,participantAlt:"5517988881111@s.whatsapp.net"}})),null);
 assert.equal(await findLegacyGroupEvidence(config,phone.split("@")[0],message,fake({...row,messageTimestamp:at-10})),null);
 assert.equal(await findLegacyGroupEvidence(config,phone.split("@")[0],message,fake({...row,key:{...row.key,remoteJid:phone}})),null);
});
