import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {defaultMailFlows,evaluateMailFlow,validateMailFlows} from "../lib/webmail-flows.ts";

const evaluate=(subject,text="",extra={})=>evaluateMailFlow(defaultMailFlows(),{subject,text,...extra},"Empresa de Teste");
test("fluxos de e-mail geram apenas texto revisável e entendem acentos",()=>{
 const match=evaluate("PEDIDO DE COTAÇÃO");
 assert.equal(match.kind,"draft");assert.equal(match.team,"Comercial");
 assert.match(match.text,/Empresa de Teste/);
 assert.equal(evaluate("empreçoado").kind,"review");
 assert.equal(evaluate("Reagendar a visita").team,"Agenda");
});
test("financeiro, licitação, conflito e risco não geram rascunho definitivo",()=>{
 assert.equal(evaluate("Nota fiscal do orçamento").team,"Financeiro");
 assert.equal(evaluate("Edital para higienização").team,"Licitações");
 assert.equal(evaluate("Orçamento e visita técnica").kind,"review");
 assert.equal(evaluate("Equipamento","Sentimos cheiro de queimado no aparelho").title,"Revisão prioritária");
});
test("cotações históricas, remetentes automáticos e mensagens sem regra não disparam sugestões",()=>{
 assert.equal(evaluate("Bom dia","Obrigado.\n> Orçamento de instalação").kind,"review");
 assert.equal(evaluate("Bom dia","Obrigado.\nEm 10 de novembro, Cliente escreveu:\nOrçamento de instalação").kind,"review");
 assert.equal(evaluate("Orçamento","",{recipient:"no-reply@example.com"}).kind,"ignore");
 assert.equal(evaluate("Orçamento","",{automatic:true}).kind,"ignore");
});
test("validação não aceita publicação automática, outras empresas ou modelos críticos",()=>{
 const defaults=defaultMailFlows();
 assert.deepEqual(validateMailFlows(defaults),defaults);
 assert.throws(()=>validateMailFlows(defaults.map(r=>({...r,autoSend:true}))));
 assert.throws(()=>validateMailFlows(defaults.map(r=>({...r,companyId:"outra"}))));
 assert.throws(()=>validateMailFlows(defaults.map(r=>r.id==="financeiro"?{...r,text:"Texto"}:r)));
 assert.throws(()=>validateMailFlows(defaults.map(r=>r.id==="agenda"?{...r,text:"Olá {{cliente}}"}:r)));
 const withDisabled=defaults.map(r=>r.id==="orcamento"||r.id==="financeiro"?{...r,enabled:false}:r);
 assert.equal(evaluateMailFlow(withDisabled,{subject:"Cotação",text:""},"").kind,"review");
 assert.equal(evaluateMailFlow(withDisabled,{subject:"Boleto",text:""},"").team,"Financeiro");
});
test("rota grava apenas regras autenticadas da empresa, sem usar SMTP",async()=>{
 const source=await readFile(new URL("../app/api/atendimento/webmail/fluxos/route.ts",import.meta.url),"utf8");
 assert.match(source,/access\.actor\.admin|access\?\.actor\.admin/);
 assert.match(source,/previous\.companyId!==companyId/);
 assert.match(source,/config\.revision!==revision/);
 assert.match(source,/commitJsonState/);
 assert.doesNotMatch(source,/smtp|sendMail|setInterval|process\.env/);
});
