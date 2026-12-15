import { test } from "node:test";
import assert from "node:assert/strict";
import {simpleParser} from "mailparser";
import {buildWebmailMime} from "../lib/webmail-mime.ts";

const addresses={from:"sender@example.invalid",to:["one@example.invalid"],cc:["copy@example.invalid"],bcc:["hidden@example.invalid"]};
test("outbound MIME keeps Cco private and preserves the reply thread and file",async()=>{
  const {raw,envelope}=await buildWebmailMime({subject:"Re: OS",text:"Texto\n\n-- \nEquipe",inReplyTo:"<thread@example.invalid>",attachments:[{filename:"test.txt",content:Buffer.from("ficcao")}]},addresses);
  const mail=await simpleParser(raw);
  assert.deepEqual(envelope.to,[...addresses.to,...addresses.cc,...addresses.bcc]);
  assert.equal(mail.bcc,undefined);
  assert.equal(mail.inReplyTo,"<thread@example.invalid>");
  assert.match(mail.text,/Equipe/);
  assert.equal(mail.attachments[0].content.toString(),"ficcao");
});
test("IMAP-only draft may retain Cco for reopening without transmitting it",async()=>{
  const {raw}=await buildWebmailMime({subject:"Rascunho",text:"Texto"},{...addresses,privateDraft:true});
  const draft=await simpleParser(raw);
  assert.equal(draft.bcc.value[0].address,addresses.bcc[0]);
});
