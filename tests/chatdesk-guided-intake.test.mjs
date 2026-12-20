import assert from "node:assert/strict";
import { test } from "node:test";
import { complaintDraft, guidedIntake, repeatedDraftFields, intakeServices } from "../lib/chatdesk-guided-intake.ts";

test("cada serviço começa com uma pergunta específica e usa apenas a ficha selecionada", () => {
  const first = intakeServices.map(service => guidedIntake(service).next);
  assert.equal(new Set(first).size, 5);
  assert.match(guidedIntake("Instalação", {capacity:"12.000 BTUs"}).next, /tubulação/);
  assert.match(guidedIntake("Instalação", {}).next, /BTUs/);
});

test("aproveita respostas preenchidas e distingue dados faltantes de negativos", () => {
  const facts = { capacity:"12.000 BTUs", infrastructure:"Sem tubulação", address:"Rua de teste", preference:"Tarde" };
  const result = guidedIntake("Instalação", facts);
  assert.equal(result.next, "");
  assert.equal(result.recorded.length, 4);
  assert.equal(result.recorded[1].value, facts.infrastructure);
  assert.match(guidedIntake("Instalação", {...facts,address:" "}).next, /endereço/);
  assert.match(guidedIntake("PMOC", {site:"Unidade teste", applianceCount:4}).next, /ambiente/);
});

test("208 e 209 aproveitam o relato registrado e avisam sobre perguntas respondidas no rascunho", () => {
  const guide = guidedIntake("Defeito",{operatingSymptom:"Desliga após cinco minutos"});
  assert.match(guide.next,/sempre ou de vez em quando/);
  assert.equal(guide.recorded[0].value,"Desliga após cinco minutos");
  assert.deepEqual(repeatedDraftFields("Olá! O QUE ACONTECE quando voce liga o equipamento?",guide.answeredQuestions),["Sintoma"]);
  assert.deepEqual(repeatedDraftFields(guide.next,guide.answeredQuestions),[]);
  assert.deepEqual(repeatedDraftFields("O que acontece quando você liga o equipamento?",guidedIntake("Defeito").answeredQuestions),[]);
});

test("211–213 oferecem encaminhamento revisável conforme a categoria",()=>{
  for (const [category,expected] of [["Atraso",/visita/],["Execução",/ordem de serviço/],["Comunicação",/histórico/],["Cobrança",/financeiro/]]) {
    const short=complaintDraft(category,false);
    const long=complaintDraft(category,true);
    assert.match(short,expected);
    assert.ok(long.startsWith(short) && long.length>short.length);
  }
  assert.match(complaintDraft("Execução",true),/avaliar.*confirmar a causa/);
  assert.equal(complaintDraft("Desconhecida",true),"");
});
