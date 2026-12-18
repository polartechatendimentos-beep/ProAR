import assert from "node:assert/strict";
import test from "node:test";
import { equipmentRoomQuestion, intakeHandoffSummary } from "../lib/chatdesk-guided-intake.ts";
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
