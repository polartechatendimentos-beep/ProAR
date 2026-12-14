import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {discoverWebmailFolders,parseWebmailFolder,signedMailText,webmailRecipients,webmailSignature} from "../lib/webmail-folders.ts";

describe("Webmail folders and composition",()=>{
 it("prefers IMAP special-use, resolves localized names, and ignores non-selectable mailboxes",()=>{
   assert.deepEqual(discoverWebmailFolders([
     {name:"Sent",path:"Sent"},
     {name:"Cópias",path:"INBOX.Cópias",specialUse:"\\Sent"},
     {name:"Caixa de saída",path:"INBOX.Caixa de saída"},
     {name:"Lixo Eletrônico",path:"INBOX.Lixo Eletrônico"},
     {name:"Lixeira",path:"INBOX.Lixeira",flags:new Set(["\\Noselect"])},
   ]),{inbox:"INBOX",sent:"INBOX.Cópias",outbox:"INBOX.Caixa de saída",junk:"INBOX.Lixo Eletrônico"});
 });
 it("rejects arbitrary folder paths and ambiguous provider folders",()=>{
   assert.equal(parseWebmailFolder("INBOX.someone"),null);
   assert.equal(discoverWebmailFolders([{name:"Spam",path:"INBOX.Spam"},{name:"Junk",path:"Junk"}]).junk,undefined);
 });
 it("requires individual valid recipients and disallows injected headers",()=>{
   assert.deepEqual(webmailRecipients("one@example.com;two@example.org, one@example.com"),["one@example.com","two@example.org"]);
   assert.equal(webmailRecipients("recipient@example.com\r\nBcc: other@example.com"),null);
   assert.equal(webmailRecipients("name <recipient@example.com>"),null);
 });
 it("retains line breaks and adds a plain-text signature once",()=>{
   assert.equal(webmailSignature("PolarTech\r\nMirassol"),"PolarTech\nMirassol");
   assert.equal(webmailSignature("é".repeat(451)),null);
   assert.equal(webmailSignature("assinatura\u0000"),null);
   assert.equal(signedMailText(" mensagem ","Equipe"),"mensagem\n\n-- \nEquipe");
 });
});
