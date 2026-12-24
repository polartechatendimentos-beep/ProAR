import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const base=new URL("../app/atendimento/",import.meta.url);
const [page,unified,css]=await Promise.all(["AdditionalWhatsAppInbox.tsx","UnifiedWhatsAppQueue.tsx","additional-whatsapp.module.css"].map(file=>readFile(new URL(file,base),"utf8")));
test("secondary channels retain independent navigation, connection, and safe reply actions",()=>{
 assert.match(page,/aria-label="Selecionar número de WhatsApp"/);
 assert.match(page,/onClick=\{\(\)=>void pair\(\)\}/);
 assert.match(page,/action:"send",phone:selected,text:draft,requestId:requestId.current/);
 assert.match(page,/key=\{companyId\+":"\+channel\+":"\+initialPhone\}/);
 assert.match(page,/styles\.contactCard/);
 assert.match(page,/data-pending=\{pending\}/);
 assert.match(page,/styles\.metrics/);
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

test("rows do not shrink or overlap in WhatsApp queues",()=>{assert.match(css,/\.root \.unifiedList>button\{[^}]+flex:0 0 auto!important[^}]+height:auto!important/);assert.match(css,/\.root \.queue \.contactCard\{height:auto!important/);assert.match(unified,/data-channel=\{row.channel\}/);});
