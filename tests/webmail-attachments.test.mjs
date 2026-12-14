import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {attachmentIndex,attachmentMime,attachmentHeaders,describeAttachment,webmailAttachmentList} from "../lib/webmail-attachments.ts";
const bytes=str=>new TextEncoder().encode(str);

test("only validated raster signatures and PDF samples get an inline-safe representation",()=>{
 assert.equal(attachmentMime(bytes("%PDF-1.4\n")), "application/pdf");
 assert.equal(attachmentMime(Uint8Array.from([137,80,78,71,13,10,26,10])), "image/png");
 assert.equal(attachmentMime(bytes("GIF89a")), "image/gif");
 assert.equal(attachmentMime(bytes("<svg onload='alert(1)'/>")), "application/octet-stream");
 assert.equal(describeAttachment({filename:"relatorio.pdf",content:bytes("<html>")},0).kind,"file");
});

test("strict indexes, duplicate names and safe filename encoding",()=>{
 assert.equal(attachmentIndex("0"),0);assert.equal(attachmentIndex("39"),39);
 for(const invalid of [null,"","00","-1","1.0","40","999999","1e1","\n0"])assert.equal(attachmentIndex(invalid),null);
 const part={filename:"../OS ação\r\n.pdf",content:bytes("%PDF-1.4\n")};
 assert.deepEqual(webmailAttachmentList([part,part]).map(f=>f.index),[0,1]);
 const h=attachmentHeaders(part,0);
 assert.match(h["Cache-Control"],/no-store/);
 assert.match(h["Content-Disposition"],/^attachment;.*a%C3%A7%C3%A3o.*\.pdf$/);
 assert.doesNotMatch(h["Content-Disposition"],/[\r\n]/);
 assert.equal(h["X-Content-Type-Options"],"nosniff");
});

test("attachment reads require a connected account and reuse mailbox validity, UID and message limit",async()=>{
 const s=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 assert.match(s,/async function detail[\s\S]*uidValidity\) !== validity[\s\S]*5_000_000/);
 const scope=s.slice(s.indexOf('if (query.has("attachment"))'),s.indexOf('const selected = query.get("account")'));
 assert.match(scope,/accounts.get\(query.get\("account"\)/);
 assert.match(scope,/withClient\(account.login,async client=>\{await openFolder\(client,folder\);return detail\(client,messageId\(uid\),validity\)/);
 assert.match(s,/parseWebmailFolder\(query.get\("folder"\)\?\?"inbox"\)/);
 assert.doesNotMatch(scope,/createTransport|sendMail|accounts.values/);
});
