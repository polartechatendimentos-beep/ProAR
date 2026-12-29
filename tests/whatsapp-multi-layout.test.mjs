import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const base=new URL("../app/atendimento/",import.meta.url);
const [page,unified,css]=await Promise.all(["AdditionalWhatsAppInbox.tsx","UnifiedWhatsAppQueue.tsx","additional-whatsapp.module.css"].map(file=>readFile(new URL(file,base),"utf8")));
test("secondary channels retain independent navigation, connection, and safe reply actions",()=>{
 assert.match(page,/aria-label="Selecionar número de WhatsApp"/);
 assert.match(page,/onClick=\{\(\)=>void pair\(\)\}/);
 assert.match(page,/action:note\?"note":"send",phone:selected,text:draft,requestId:operationId/);
 assert.match(page,/const operationId=\(note\?entry.noteId:entry.replyId\)\|\|crypto.randomUUID\(\)/);
 assert.match(page,/patchFor\(selected,previous=>\(\{\.\.\.previous,\[note\?"noteId":"replyId"\]:operationId\}\)\)/);
 assert.match(page,/note\?!thread.canManage:!thread.canReply/);
 assert.match(page,/key=\{companyId\+":"\+channel\+":"\+initialPhone\}/);
 assert.match(page,/styles\.contactCard/);
 assert.match(page,/data-pending=\{pending\}/);
 assert.match(page,/<InboxQuickFilters ariaLabel="Filtros rápidos deste número" onSelect=\{setQueueView\}/);
 assert.match(page,/styles\.channelNav/);
 assert.match(page,/aria-label="Voltar à lista"/);
 assert.match(css,/\.workspace\[data-selected=false\] \.thread\{display:none\}/);
 assert.match(css,/\.workspace\[data-selected=true\] \.queue\{display:none\}/);
});
test("unified view keeps channel identity and opens the source conversation",()=>{
 assert.match(unified,/styles\.channelOverview/);
 assert.match(unified,/key=\{multiWhatsAppKey\(row\)\}/);
 assert.match(unified,/onClick=\{\(\)=>onOpen\(row\)\}/);
 assert.match(unified,/labels\[row.channel\]/);
});

test("scrolling additional WhatsApp lists never shrink conversation cards",()=>{
 const card=css.match(/\.root \.unifiedList>button\{[^}]+flex:0 0 auto!important[^}]+\}/)?.[0];
 assert.ok(card,"unified card must opt out of flex shrinking");
 assert.match(card,/height:auto!important/);
 assert.match(card,/min-height:76px!important/);
 assert.match(card,/overflow:hidden/);
 assert.match(css,/\.root \.queue \.contactCard\{height:auto!important;max-height:none!important;min-height:72px!important;flex:0 0 auto!important/);
 assert.match(css,/\.root \.unifiedList>button\{grid-template-columns:34px minmax\(0,1fr\);grid-template-rows:auto auto/);
 assert.match(css,/\.root \.unifiedList\{max-height:none;overflow:visible\}/);
 assert.match(css,/\.root \.composer\{display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
 assert.match(unified,/data-channel=\{row.channel\}/);
 assert.match(unified,/data-waiting=\{chatQueuePriority/);
});
