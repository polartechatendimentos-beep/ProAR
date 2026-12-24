import test from "node:test";import assert from "node:assert/strict";import {readFile} from "node:fs/promises";
const mail=await readFile(new URL("../app/atendimento/Webmail.tsx",import.meta.url),"utf8");
const attachment=await readFile(new URL("../app/atendimento/WhatsAppAttachment.tsx",import.meta.url),"utf8");
const pdf=await readFile(new URL("../app/atendimento/WebmailAttachments.tsx",import.meta.url),"utf8");
test("mail accounts show their full address rather than only the local part",()=>{assert.match(mail,/className=\{styles\.accountAddress\}\>\{a\.address\}/);assert.match(mail,/letter\.accountId/);});
test("WhatsApp attachments retain account routing and reuse the hardened PDF viewer only after explicit open",()=>{assert.match(attachment,/new URLSearchParams\(\{phone,channel,id:message\.id,direction:message\.direction\}\)/);assert.match(attachment,/onClick=\{\(\)=>void load\(\)\}/);assert.match(attachment,/file\.type==="application\/pdf"\?<PdfAttachment blob=\{file\.blob\}/);assert.match(pdf,/isEvalSupported:false,enableXfa:false/);});
