import test from "node:test";
import assert from "node:assert/strict";
import {chatMessageStatus} from "../lib/chatdesk-message-status.ts";
test("sending state never implies recipient delivery without provider receipt",()=>{
 assert.equal(chatMessageStatus("accepted").icon,"✓");
 assert.match(chatMessageStatus("accepted").label,/entrega não confirmada/);
 assert.equal(chatMessageStatus("accepted","delivered").icon,"✓✓");
 assert.equal(chatMessageStatus("accepted","read").tone,"read");
 assert.equal(chatMessageStatus("accepted","failed").tone,"failed");
 assert.equal(chatMessageStatus("processing").icon,"…");
 assert.equal(chatMessageStatus("blocked-optout").icon,"!");
 assert.equal(chatMessageStatus("unknown").icon,"?");
 assert.equal(chatMessageStatus(),null);
});
