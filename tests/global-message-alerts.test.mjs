import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {observeMailNoticeBoxes} from "../lib/global-message-alerts.ts";
const box=(key,validity,uids)=>({key,validity,uids});
test("first observation is baseline and an empty mailbox signals its first subsequent message",()=>{
 const first=observeMailNoticeBoxes([box("comercial","124",[]),box("financeiro","2",[42])],new Map());
 assert.equal(first.added,0);
 const next=observeMailNoticeBoxes([box("comercial","124",[1,1]),box("financeiro","2",[42,43])],first.cursors);
 assert.equal(next.added,2);
 assert.equal(observeMailNoticeBoxes([box("comercial","124",[1]),box("financeiro","2",[42,43])],next.cursors).added,0);
});
test("a provider outage does not discard the cursor; a new mailbox validity starts a new baseline",()=>{
 const first=observeMailNoticeBoxes([box("a","3",[11])],new Map());
 const outage=observeMailNoticeBoxes([],first.cursors);
 const recovered=observeMailNoticeBoxes([box("a","3",[11,12,0,-3,1.2])],outage.cursors);
 assert.equal(recovered.added,1);
 const resync=observeMailNoticeBoxes([box("a","4",[1,2])],recovered.cursors);
 assert.equal(resync.added,0);
 assert.equal(resync.cursors.size,1);
});
test("summary endpoints retain authenticated, read-only, minimal payloads",async()=>{
 const wa=await readFile(new URL("../app/api/atendimento/route.ts",import.meta.url),"utf8");
 const mail=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 const waNotice=wa.slice(wa.indexOf('has("avisos")'),wa.indexOf('const phone ='));
 assert.match(wa.slice(0,wa.indexOf('has("avisos")')),/chatAccess\(request\)/);
 assert.match(waNotice,/listChats\(access.companyId,access.actor,0\)/);
 assert.doesNotMatch(waNotice,/incoming\.text|chat\.name|dispatchEvolutionJob/);
 const mailNotice=mail.slice(mail.indexOf('has("avisos")'),mail.indexOf('has("watch")'));
 assert.match(mail.slice(0,mail.indexOf('has("avisos")')),/credentials\(req,scope\)/);
 assert.match(mailNotice,/\{uid:true\}/);
 assert.doesNotMatch(mailNotice,/envelope|source|sendMail|login\.user/);
});
