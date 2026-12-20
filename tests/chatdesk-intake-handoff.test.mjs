import assert from "node:assert/strict";
import test from "node:test";
import { differentConversationUnit, equipmentRoomQuestion, intakeHandoffSummary, transferDraft } from "../lib/chatdesk-guided-intake.ts";
import { applyChatCommand } from "../lib/chatdesk-local.ts";

test("pergunta pelo ambiente de cada aparelho somente para um conjunto", () => {
  assert.equal(equipmentRoomQuestion(), "");
  assert.equal(equipmentRoomQuestion({applianceCount:1}), "");
  assert.match(equipmentRoomQuestion({applianceCount:3, room:"Recepção"}), /cada um dos 3 aparelhos/);
});

test("a equipe salva o resumo revisado como nota interna com autoria e permissão", () => {
  const summary = intakeHandoffSummary({service:"Avaliação", errorCode:"e04-A", labelInaccessible:true, pending:["modelo"], urgent:true});
  assert.match(summary, /e04-A/);
  assert.match(summary, /A confirmar: modelo/);
  assert.equal(intakeHandoffSummary({pending:[]}), "");
  const actor = {username:"teste",displayName:"Equipe fictícia",sectors:["Geral"],writeSectors:["Geral"]};
  const chat = {companyId:"simulada",phone:"5511990000000",sector:"Geral",requests:[],messages:[],revision:0};
  const command = {action:"note", requestId:"00000000-0000-4000-8000-000000000001", text:summary + "\nRevisado pela equipe"};
  assert.throws(()=>applyChatCommand(chat,{...actor,writeSectors:[]},command,"2026-12-17T12:00:00Z"), /Acesso negado/);
  const result=applyChatCommand(chat,actor,command,"2026-12-17T12:00:00Z");
  assert.deepEqual(result.chat.messages.map(m=>[m.direction,m.actor,m.text]), [["note","teste",command.text]]);
});

test("histórico avisa sobre unidade distinta e ignora filtro geral e diferenças de grafia simples", () => {
  assert.equal(differentConversationUnit("Loja  Norte","Loja Sul"),true);
  assert.equal(differentConversationUnit(" Loja  Norte","LOJA NORTE"),false);
  assert.equal(differentConversationUnit("Loja Norte",""),false);
  assert.equal(differentConversationUnit(undefined,"Sul"),false);
});

test("resumo da transferência conserva a pergunta recente e só cita resposta entregue", () => {
  const messages = [
    ...Array.from({length:40},(_,i)=>({direction:"in",text:"Histórico "+i})),
    {direction:"out",deliveryStatus:"delivered",text:"Visita confirmada"},
    {direction:"out",deliveryStatus:"failed",text:"Resposta falhou"},
    {direction:"note",text:"Anotação reservada"},
    {direction:"in",text:"Quem vem amanhã?"}
  ];
  const draft=transferDraft(messages,{service:"Inspeção",pending:["nome do técnico"]});
  assert.match(draft,/Inspeção/);
  assert.match(draft,/Quem vem amanhã/);
  assert.match(draft,/Visita confirmada/);
  assert.match(draft,/A confirmar: nome do técnico/);
  assert.doesNotMatch(draft,/reservada|falhou|Histórico/);
  assert.equal(transferDraft([]),"");
  assert.ok(transferDraft(messages,{symptom:"x".repeat(2000)}).length <= 1000);
});
