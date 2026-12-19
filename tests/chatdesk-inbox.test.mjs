import test from "node:test";
import assert from "node:assert/strict";
import {inboxItems} from "../lib/chatdesk-inbox.ts";

const email=(uid,date,extra={})=>({uid,date,accountId:"fixture",address:"licitacoes@example.com",validity:"25",sender:"Prefeitura",subject:"Higienização e PMOC",unread:true,...extra});
const urgent={id:"urgente",updatedAt:"2026-12-08T10:00:00Z",priority:true};
const wa={id:"wa",updatedAt:"2026-12-08T11:00:00Z"};
const m=email(10,"2026-12-08T11:05:00Z");
const older=email(2,"2026-12-08T09:00:00Z");
const preferences={channel:"all",search:"",whatsappFilters:false,prioritized:c=>!!c.priority};
const keys=rows=>rows.map(row=>row.channel==="whatsapp"?row.chat.id:row.mail.uid);

test("queue keeps WhatsApp priorities and places mail among recent conversations",()=>{
 assert.deepEqual(keys(inboxItems([urgent,wa],[older,m],preferences)),["urgente",10,"wa",2]);
});
test("channel filters are explicit; WhatsApp-only supervision does not silently classify emails",()=>{
 assert.deepEqual(keys(inboxItems([wa],[m],{...preferences,channel:"whatsapp"})),["wa"]);
 assert.deepEqual(keys(inboxItems([wa],[m],{...preferences,whatsappFilters:true})),["wa"]);
 assert.deepEqual(keys(inboxItems([wa],[m],{...preferences,channel:"email",whatsappFilters:true,search:"higienizacao"})),[10]);
 assert.deepEqual(keys(inboxItems([],[m],{...preferences,channel:"email",search:"licitacoes@"})),[10]);
 assert.deepEqual(keys(inboxItems([],[m],{...preferences,search:"financeiro"})),[]);
});

test("mixed inbox ranks priority first, sorts remaining rows, and deduplicates only the exact mailbox identity",()=>{
 const newer={id:"new",updatedAt:"2026-12-08T12:00:00Z"};
 const reused={...m,validity:"26"},different={...m,accountId:"financeiro"};
 const rows=inboxItems([wa,newer,urgent],[m,{...m,unread:false},different,reused,older],preferences);
 assert.deepEqual(keys(rows),["urgente","new",10,10,10,"wa",2]);
 const mails=rows.flatMap(row=>row.channel==="email"?[row.mail]:[]);
 assert.equal(mails.find(row=>row.accountId==="fixture"&&row.validity==="25"&&row.uid===10).unread,false);
 assert.equal(mails.filter(row=>row.uid===10).length,3);
 assert.deepEqual(keys(inboxItems([wa,newer,urgent],[m],{...preferences,whatsappFilters:true})),["wa","new","urgente"]);
});
