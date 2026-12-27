import test from "node:test";
import assert from "node:assert/strict";
import {employeePublicJobTitle,employeeSignatureIdentity,formatEmployeeChatSignature,validEmployeeJobTitle} from "../lib/employee-public-identity.ts";
import {applyChatCommand,chatSignature} from "../lib/chatdesk-local.ts";
import {readFileSync} from "node:fs";
const employee={id:"E1",employeeUsername:"tiago.viana",name:"Tiago Viana",status:"Ativo",employeeRole:"Administrador",employeeJobTitle:"Supervisor Técnico"};
const state=rows=>({_companyId:"T",moduleRecords:{"Funcionários":rows}});
test("signature uses exact employee name and independently registered job title, not the administrator access role",()=>{
 const identity=employeeSignatureIdentity(state([employee]),"T","TIAGO.VIANA");
 assert.deepEqual(identity,{name:"Tiago Viana",jobTitle:"Supervisor Técnico"});
 const actor={username:"tiago.viana",displayName:"Conta administrativa",role:"Administrador",admin:true,canWrite:true,sectors:["Geral"],writeSectors:["Geral"],signatureIdentity:identity};
 assert.equal(chatSignature(actor),"*Tiago Viana — Supervisor Técnico:*");
 const chat={companyId:"T",phone:"5517999999999",name:"Cliente fictício",sector:"Geral",stage:"Novo contato",assignee:"",messages:[],requests:[],revision:1,botPaused:false,optOut:false};
 const sent=applyChatCommand(chat,actor,{requestId:"00000000-0000-4000-a000-000000000001",action:"send",text:"Teste fictício"},"2026-12-27T15:00:00Z").chat;
 assert.equal(sent.messages[0].text,"*Tiago Viana — Supervisor Técnico:*\nTeste fictício");assert.equal(sent.messages[0].actor,"tiago.viana");assert.equal(actor.role,"Administrador");
 const old=applyChatCommand(chat,{...actor,signatureIdentity:undefined},{requestId:"00000000-0000-4000-a000-000000000002",action:"send",text:"Teste"},"2026-12-27T15:00:00Z").chat;
 assert.equal(old.messages[0].text,"*Conta administrativa:*\nTeste");
});
test("old professional field can be used but access-only roles and contract labels cannot become public titles",()=>{
 assert.equal(employeePublicJobTitle({employeeRole:"Técnico de Campo"}),"Técnico de Campo");
 assert.equal(employeePublicJobTitle({employeeRole:"Administrador"}),"");
 assert.equal(employeePublicJobTitle({employeeRole:"Técnico de Campo",employeeJobTitle:""}),"");
 assert.equal(employeePublicJobTitle({employeeRole:"Administrador",employeeJobTitle:"Administrador de operações"}),"Administrador de operações");
 assert.equal(formatEmployeeChatSignature("A\n*B*",{name:"A\n*B*",jobTitle:"Técnico\n*"}),"*A B — Técnico:*");
 assert.equal(validEmployeeJobTitle("Gerente Comercial"),true);
 for(const value of ["Cargo\nOutro","*Administrador*","x".repeat(71),null])assert.equal(validEmployeeJobTitle(value),false);
});
test("foreign tenants, duplicate logins and IDs, unlinked and inactive employees are never used",()=>{
 for(const rows of [[{...employee,status:"Inativo"}],[employee,{...employee,id:"E2"}],[employee,{...employee,employeeUsername:"other"}],[{...employee,companyId:"X"}],[{...employee,employeeUsername:"other"}]])assert.equal(employeeSignatureIdentity(state(rows),"T","tiago.viana"),null);
 assert.equal(employeeSignatureIdentity(state([employee]),"X","tiago.viana"),null);
 assert.equal(employeeSignatureIdentity({moduleRecords:state([employee]).moduleRecords},"T","tiago.viana"),null);
});
test("all manual WhatsApp send routes resolve staff title on the server without changing access checks",()=>{
 for(const path of ["../app/api/atendimento/route.ts","../app/api/whatsapp/channels/[channel]/route.ts","../app/api/atendimento/midia/route.ts"]){
  const src=readFileSync(new URL(path,import.meta.url),"utf8");assert.match(src,/resolveChatSignatureActor\(access\.companyId,access\.actor\)/);assert.match(src,/applyChatCommand\([^,]+,\s*signatureActor,/);
 }
 const ui=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 assert.match(ui,/Cargo \/ Função exercida/);assert.match(ui,/employeeJobTitle:d\.employeeJobTitle\?\?employeePublicJobTitle\(d\)/);
});
