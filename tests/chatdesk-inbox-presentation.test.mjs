import test from "node:test";
import assert from "node:assert/strict";
import {inboxSearchMatches,inboxTimestamp,inboxMessageStatus} from "../lib/chatdesk-inbox-presentation.ts";
test("shared queue searches accept accent, formatting and exact digit fragments without changing identity",()=>{
 assert.equal(inboxSearchMatches("joao  silva",["JOÃO SILVA"]),true);
 assert.equal(inboxSearchMatches("(17) 99243-4646",["Contato"],"5517992434646"),true);
 assert.equal(inboxSearchMatches("17 99243-4646",["Contato"],"5517992434647"),false);
 assert.equal(inboxSearchMatches("audio",["áudio"]),true);
 assert.equal(inboxSearchMatches("movimento 123",["Contato"],"5517991231234"),false);
});
test("all channels use São Paulo time and distinguish accepted, delivered and read",()=>{
 assert.equal(inboxTimestamp("2026-12-29T02:00:00.000Z",true),"23:00");
 assert.match(inboxTimestamp("2026-12-29T02:00:00.000Z"),/28\/12\/2026|28\/12\/26/);
 assert.equal(inboxTimestamp("invalid"),"");
 assert.match(inboxMessageStatus("out",undefined,"accepted"),/entrega não confirmada/);
 assert.equal(inboxMessageStatus("out","delivered","accepted"),"Entrega confirmada pelo WhatsApp");
 assert.equal(inboxMessageStatus("out","read","accepted"),"Lida no WhatsApp");
 assert.equal(inboxMessageStatus("out","failed","accepted"),"Falha informada pelo WhatsApp");
 assert.equal(inboxMessageStatus("in",undefined,"accepted"),"Recebida");
});
