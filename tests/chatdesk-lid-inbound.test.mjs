import test from "node:test";
import assert from "node:assert/strict";
import {parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery, evolutionInboundSkips, unresolvedEvolutionMessages} from "../lib/chatdesk-events.ts";

const instance = "fixture-instance";
const at = Math.floor(Date.now() / 1000) - 10;
const upsert = key => ({event: "messages.upsert", instance, data: {key: {id: "lid-1", ...key}, pushName: "Cliente", message: {conversation: "oi"}, messageTimestamp: at}});

test("inbound from a LID chat uses the phone address Evolution sends beside it", () => {
  for (const extra of [{remoteJidAlt: "5517999990000@s.whatsapp.net"}, {senderPn: "5517999990000@s.whatsapp.net"}]) {
    const [event] = parseEvolutionInbound(upsert({fromMe: false, remoteJid: "123456789012345@lid", addressingMode: "lid", ...extra}), instance);
    assert.equal(event?.phone, "5517999990000");
    assert.equal(event?.text, "oi");
  }
});

test("outbound and delivery records in LID chats keep the phone address", () => {
  const [sent] = parseEvolutionOutbound(upsert({fromMe: true, remoteJid: "123456789012345@lid", remoteJidAlt: "5517999990000@s.whatsapp.net", senderPn: "5517888880000@s.whatsapp.net"}), instance);
  assert.equal(sent?.phone, "5517999990000");
  const [receipt] = parseEvolutionDelivery({event: "messages.update", instance, data: {keyId: "lid-2", remoteJid: "123456789012345@lid", remoteJidAlt: "5517999990000@s.whatsapp.net", senderPn: "5517888880000@s.whatsapp.net", fromMe: true, status: "DELIVERY_ACK"}}, instance);
  assert.equal(receipt?.phone, "5517999990000");
});

test("plain phone chats still parse, and skipped records are counted by reason", () => {
  assert.equal(parseEvolutionInbound(upsert({fromMe: false, remoteJid: "5517999990000@s.whatsapp.net"}), instance)[0]?.phone, "5517999990000");
  const lidOnly = upsert({fromMe: false, remoteJid: "123456789012345@lid"});
  assert.deepEqual(parseEvolutionInbound(lidOnly, instance), []);
  assert.deepEqual(evolutionInboundSkips(lidOnly), {lid_without_phone: 1});
  assert.deepEqual(evolutionInboundSkips(upsert({fromMe: false, remoteJid: "120363000000000000@g.us"})), {group: 1});
});

test("private chats use the destination JID instead of a different sender or participant number",()=>{
 const remoteJid="5517999990000@s.whatsapp.net",other="5517888880000@s.whatsapp.net";
 for(const fromMe of [true,false]){
  const packet=upsert({fromMe,remoteJid,senderPn:other,participantAlt:other});
  const parser=fromMe?parseEvolutionOutbound:parseEvolutionInbound;
  assert.equal(parser(packet,instance)[0]?.phone,"5517999990000");
 }
 const receipt={event:"messages.update",instance,data:{keyId:"r1",fromMe:true,remoteJid,senderPn:other,status:"DELIVERY_ACK"}};
 assert.equal(parseEvolutionDelivery(receipt,instance)[0]?.phone,"5517999990000");
});
test("groups, status, broadcasts and conflicting direct addresses never become private customer conversations",()=>{
 const alt="5517999990000@s.whatsapp.net";
 for(const remoteJid of ["120363000000000000@g.us","status@broadcast","123@newsletter","5517888880000@s.whatsapp.net"]){
  for(const fromMe of [true,false]){
   const packet=upsert({fromMe,remoteJid,remoteJidAlt:alt,senderPn:alt,participantAlt:alt});
   assert.equal((fromMe?parseEvolutionOutbound:parseEvolutionInbound)(packet,instance).length,0);
  }
 }
});
test("outgoing LID sender-only address cannot become a conversation or receipt for the sender",()=>{
 const key={fromMe:true,remoteJid:"123456789012345@lid",senderPn:"5517888880000@s.whatsapp.net"};
 assert.equal(parseEvolutionOutbound(upsert(key),instance).length,0);
 assert.equal(parseEvolutionDelivery({event:"messages.update",instance,data:{...key,keyId:"r1",status:"DELIVERY_ACK"}},instance).length,0);
});

test("unresolved private records are preserved for review without selecting an arbitrary recipient",()=>{
 const packet=upsert({fromMe:true,remoteJid:"123456789012345@lid",senderPn:"5517888880000@s.whatsapp.net"});
 packet.apikey="not-stored";packet.data.mediaUrl="https://example.invalid/private";
 const [held]=unresolvedEvolutionMessages(packet,instance);
 assert.equal(held.id,"lid-1");assert.equal(held.remote,"123456789012345@lid");assert.equal(held.text,"oi");
 assert.doesNotMatch(JSON.stringify(held),/not-stored|example.invalid/);
 assert.deepEqual(unresolvedEvolutionMessages({...packet,instance:"other"},instance),[]);
 assert.deepEqual(unresolvedEvolutionMessages(upsert({fromMe:false,remoteJid:"123@g.us",senderPn:"5517888880000@s.whatsapp.net"}),instance),[]);
});
