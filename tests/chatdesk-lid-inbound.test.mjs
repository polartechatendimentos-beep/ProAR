import test from "node:test";
import assert from "node:assert/strict";
import {parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery, evolutionInboundSkips} from "../lib/chatdesk-events.ts";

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
  const [sent] = parseEvolutionOutbound(upsert({fromMe: true, remoteJid: "123456789012345@lid", senderPn: "5517999990000@s.whatsapp.net"}), instance);
  assert.equal(sent?.phone, "5517999990000");
  const [receipt] = parseEvolutionDelivery({event: "messages.update", instance, data: {keyId: "lid-2", remoteJid: "123456789012345@lid", senderPn: "5517999990000@s.whatsapp.net", fromMe: true, status: "DELIVERY_ACK"}}, instance);
  assert.equal(receipt?.phone, "5517999990000");
});

test("plain phone chats still parse, and skipped records are counted by reason", () => {
  assert.equal(parseEvolutionInbound(upsert({fromMe: false, remoteJid: "5517999990000@s.whatsapp.net"}), instance)[0]?.phone, "5517999990000");
  const lidOnly = upsert({fromMe: false, remoteJid: "123456789012345@lid"});
  assert.deepEqual(parseEvolutionInbound(lidOnly, instance), []);
  assert.deepEqual(evolutionInboundSkips(lidOnly), {lid_without_phone: 1});
  assert.deepEqual(evolutionInboundSkips(upsert({fromMe: false, remoteJid: "120363000000000000@g.us"})), {group: 1});
});
