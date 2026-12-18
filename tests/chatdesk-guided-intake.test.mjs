import assert from "node:assert/strict";
import { test } from "node:test";
import { guidedIntake, intakeServices } from "../lib/chatdesk-guided-intake.ts";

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
