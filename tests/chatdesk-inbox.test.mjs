import test from "node:test";
import assert from "node:assert/strict";
import {inboxView} from "../lib/chatdesk-inbox.ts";

const email=(uid,date,extra={})=>({uid,date,accountId:"fixture",address:"licitacoes@example.com",validity:"25",sender:"Prefeitura",subject:"Higienização e PMOC",unread:true,...extra});
const urgent={id:"urgente",updatedAt:"2026-12-08T10:00:00Z",priority:true};
const wa={id:"wa",updatedAt:"2026-12-08T11:00:00Z"};
const m=email(10,"2026-12-08T11:05:00Z");
const older=email(2,"2026-12-08T09:00:00Z");
const preferences={channel:"all",search:"",whatsappFilters:false,prioritized:c=>!!c.priority};
const keys=view=>view.rows.map(row=>row.channel==="whatsapp"?row.chat.id:row.mail.uid);

test("queue keeps WhatsApp priorities and places mail among recent conversations",()=>{
 assert.deepEqual(keys(inboxView([urgent,wa],[older,m],preferences)),["urgente",10,"wa",2]);
});
test("channel filters are explicit; WhatsApp-only supervision does not silently classify emails",()=>{
 assert.deepEqual(keys(inboxView([wa],[m],{...preferences,channel:"whatsapp"})),["wa"]);
 assert.deepEqual(keys(inboxView([wa],[m],{...preferences,whatsappFilters:true})),["wa"]);
 assert.deepEqual(keys(inboxView([wa],[m],{...preferences,channel:"email",whatsappFilters:true,search:"higienizacao"})),[10]);
 assert.deepEqual(keys(inboxView([],[m],{...preferences,channel:"email",search:"licitacoes@"})),[10]);
 assert.deepEqual(keys(inboxView([],[m],{...preferences,search:"financeiro"})),[]);
});

test("contadores dos canais acompanham a mesma busca e as restrições da fila",()=>{
 const mail=[m,email(12,m.date,{subject:"Pagamento",sender:"Banco"})];
 for(const whatsappFilters of [false,true]){
   for(const channel of ["all","whatsapp","email"]){
     const view=inboxView([wa],mail,{...preferences,search:"pmoc",channel,whatsappFilters});
     assert.deepEqual(view.counts,{all:whatsappFilters?1:2,whatsapp:1,email:1});
     assert.equal(view.rows.length,view.counts[channel]);
   }
 }
});

test("busca de e-mail localiza cada campo e descarta coincidência entre remetente e assunto",()=>{
 const rows=[email(1,m.date,{sender:"Ana Júlia",subject:"Revisão de proposta",address:"comercial@example.test"})];
 for(const search of ["julia","revisao","COMERCIAL@"]) {
   assert.deepEqual(keys(inboxView([],rows,{...preferences,search})),[1]);
 }
 assert.deepEqual(keys(inboxView([],rows,{...preferences,search:"Júlia Revisão"})),[]);
});
