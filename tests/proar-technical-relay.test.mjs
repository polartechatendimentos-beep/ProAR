import test from "node:test";
import assert from "node:assert/strict";
import {planTechnicalRelay} from "../lib/proar-technical-relay.ts";
import {simulateTechnicalRelay} from "../lib/proar-technical-relay-simulation.ts";
const now=Date.parse("2026-12-26T20:00:00Z"),companyId="SIM",customerPhone="5517999990010",staffA="5517999990011",staffB="5517999990012",connection={channel:"2",accountNumber:"551721222806",instance:"fixture"},reference="REL123456";
const fixture=()=>({companyId,reference,connection,customerPhone,recipientPhones:[staffA,staffB],expiresAt:now+30*60_000,processed:[]});
const live={companyId,customerPhone,connection,handoffPending:true,optOut:false,assignedInCentral:false};
const event=(id,phone,text,extra={})=>({companyId,phone,origin:connection,id,text,at:now,...extra});
test("first responsible claims, another cannot reply, and explicit confirmation prepares a single send on the original account only",()=>{
 const c=fixture(),before=structuredClone(c);
 const a=planTechnicalRelay(c,event("1",staffA,"ASSUMIR "+reference),live,now);
 assert.equal(a.status,"claimed");assert.equal(a.state.ownerPhone,staffA);assert.deepEqual(c,before);
 assert.equal(planTechnicalRelay(a.state,event("2",staffB,"ASSUMIR "+reference),live,now).status,"blocked");
 const draft=planTechnicalRelay(a.state,event("3",staffA,"RESPONDER "+reference+" Posso verificar o equipamento."),live,now);
 assert.equal(draft.status,"preview");assert.equal(draft.dispatch,undefined);assert.match(draft.reply,/Ainda não enviada/);
 const confirm="CONFIRMAR ENVIO "+reference+" "+draft.state.draft.token;
 const sent=planTechnicalRelay(draft.state,event("4",staffA,confirm),live,now);
 assert.equal(sent.status,"ready_to_dispatch");assert.deepEqual(sent.dispatch.connection,connection);assert.equal(sent.dispatch.to,customerPhone);assert.equal(sent.dispatch.text,"Posso verificar o equipamento.");
 assert.equal(planTechnicalRelay(sent.state,event("4",staffA,confirm),live,now).status,"blocked");
 assert.equal(planTechnicalRelay(sent.state,event("5",staffA,confirm),live,now).status,"blocked");
});
test("relay rejects other companies, account swaps, unrelated text, expired cases, opt-out and Central takeover",()=>{
 const c=fixture(),a=planTechnicalRelay(c,event("1",staffA,"ASSUMIR "+reference),live,now);
 const draft=planTechnicalRelay(a.state,event("2",staffA,"RESPONDER "+reference+" Teste"),live,now);
 const confirm="CONFIRMAR ENVIO "+reference+" "+draft.state.draft.token;
 const bad=[
  [event("3",staffB,confirm),live,now],
  [event("3",staffA,confirm,{companyId:"OTHER"}),live,now],
  [event("3",staffA,confirm,{origin:{...connection,accountNumber:"5517999999999"}}),live,now],
  [event("3",staffA,confirm),{...live,optOut:true},now],
  [event("3",staffA,confirm),{...live,assignedInCentral:true},now],
  [event("3",staffA,confirm),{...live,customerPhone:"5517999992222"},now],
  [event("3",staffA,"Mensagem sem comando"),live,now],
  [event("3",staffA,confirm,{at:now+6*60_000}),live,now+6*60_000]
 ];
 for(const [e,l,t] of bad){const p=planTechnicalRelay(draft.state,e,l,t);assert.equal(p.status,"blocked");assert.equal(p.dispatch,undefined);}
 const cancelled=planTechnicalRelay(draft.state,event("5",staffA,"CANCELAR ENVIO "+reference),live,now);assert.equal(cancelled.status,"cancelled");assert.equal(cancelled.state.draft,undefined);
});
test("simulator returns only fictitious outcomes, with blocked second staff or changed origin",()=>{
 const a=simulateTechnicalRelay("continuar",now);assert.equal(a.timeline.at(-1).status,"ready_to_dispatch");assert.match(a.notice,/sem enviar WhatsApp/);
 for(const scenario of ["segundo_tecnico","origem_incorreta","confirmacao_errada","expirado","cliente_optout"])assert.equal(simulateTechnicalRelay(scenario,now).timeline.at(-1).status,"blocked",scenario);
});
