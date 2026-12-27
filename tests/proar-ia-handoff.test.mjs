import test from "node:test";
import assert from "node:assert/strict";
import {attendanceHandoffDraft} from "../lib/proar-ia-handoff.ts";
const companyId="SIM",phone="5517999991111",account="551721222806",origin={channel:"principal",instance:"fixture",accountNumber:account},start=Date.parse("2026-12-26T20:00:00Z"),at=(n)=>new Date(start+n*1000).toISOString();
const incoming=(id,text,n,extra={})=>({id,direction:"in",origin,text,at:at(n),...extra});
const outgoing=(id,text,n,key,extra={})=>({id:"local:"+id,direction:"out",origin,text,at:at(n),actor:"local-assistant",status:"accepted",assistantReplyKey:key,providerMessageId:"test:"+id,...extra});
const chat=(messages,extra={})=>({companyId,phone,name:"Nome não confirmado",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:false,optOut:false,messages,requests:[],revision:1,updatedAt:at(0),...extra});
test("operator summary reconstructs current literal data, omits sensitive topics and never claims diagnosis or booking",()=>{
 const c=chat([incoming("a","Meu ar não gela em Mirassol, bairro Centro",0),outgoing("a","Está saindo ar normalmente?",1,"tecnico:dialogo:frio:fluxo"),incoming("b","Sim",2),outgoing("b","Desde quando isso está acontecendo?",3,"tecnico:dialogo:frio:inicio"),incoming("c","2 dias",4),incoming("d","Meu CPF 12345678900 e pix 999999",5),incoming("e","Midea 12000 BTUs",6)],{intake:{symptom:"PROBLEMA ANTIGO",city:"CIDADE ANTIGA",pending:[],updatedAt:at(0)}});
 const before=structuredClone(c),result=attendanceHandoffDraft(c,companyId,"principal",account);
 assert.equal(result.status,"ready");assert.match(result.text,/Mirassol/);assert.match(result.text,/Centro/);assert.match(result.text,/2 dias/);assert.match(result.text,/midea/i);assert.match(result.text,/Nenhum diagnóstico/);
 assert.doesNotMatch(result.text,/12345678900|pix 999999|PROBLEMA ANTIGO|CIDADE ANTIGA|Nome não confirmado/);
 assert.match(result.text,/sensível não incluído/);assert.deepEqual(c,before);
});
test("summary for a new appliance never carries the previous equipment or location",()=>{
 const c=chat([incoming("a","Meu Gree não gela em Mirassol, bairro Centro",0),outgoing("a","Desde quando isso está acontecendo?",1,"tecnico:dialogo:frio:inicio"),incoming("b","Ontem",2),incoming("c","Tenho outro aparelho que não liga",3),incoming("d","Samsung",4)]);
 const result=attendanceHandoffDraft(c,companyId,"principal",account);
 assert.equal(result.status,"ready");assert.match(result.text,/Samsung/i);assert.doesNotMatch(result.text,/Gree|Mirassol|Centro|Ontem/);assert.equal(result.partial,true);
});
test("mixed accounts, unverified tenant, hidden and edited turns are blocked, including same phone on another account",()=>{
 for(const c of [chat([incoming("a","Conteúdo privado",0,{origin:{...origin,instance:"different"}}),incoming("b","Meu ar não gela",1)]),chat([incoming("a","Conteúdo privado",0,{hiddenLocally:{at:at(0),by:"test"}}),incoming("b","Meu ar não gela",1)]),chat([incoming("a","Conteúdo privado",0,{editedAt:at(0)})]),chat([incoming("a","Conteúdo privado",0)],{companyId:"OTHER"})]){
  const result=attendanceHandoffDraft(c,companyId,"principal",account);assert.equal(result.status,"unverified");assert.doesNotMatch(JSON.stringify(result),/Conteúdo privado/);
 }
 const extraOrigin={channel:"2",instance:"extra",accountNumber:"5517999993333"},extra=chat([incoming("a","Meu ar está com cheiro de queimado",0,{origin:extraOrigin})],{channelId:"2"});
 const result=attendanceHandoffDraft(extra,companyId,"2",extraOrigin.accountNumber);assert.equal(result.status,"ready");assert.equal(result.urgent,true);assert.match(result.text,/avaliação humana prioritária/);
 assert.equal(attendanceHandoffDraft(extra,companyId,"principal",account).status,"unverified");
});
