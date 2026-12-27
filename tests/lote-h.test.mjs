import test from "node:test";
import assert from "node:assert/strict";
import { budgetLinkPayload, budgetVersion, decideBudget, budgetLinkId } from "../lib/budget-link.ts";
import { budgetExpiry, budgetFunnel } from "../lib/budget-insights.ts";

const budget = { id: "ORC-1", client: "Clínica Sol", value: 1500, endDate: "2026-12-20", date: "2026-12-10", purchaseItems: [{ description: "Instalação split 12k", quantity: 1, unitValue: 1500 }, { description: "Frete interno", kind: "Custo adicional", quantity: 1, unitValue: 50 }] };

test("link de aprovação: só itens do cliente, aceite com nome e versão", () => {
  assert.equal(budgetLinkId("polartech-principal", "ORC-1"), "budgetlink-polartech-principal-ORC-1");
  const payload = budgetLinkPayload(budget, { id: "polartech-principal", name: "PolarTech" }, "t".repeat(32));
  assert.equal(payload.items.length, 1); assert.equal(payload.total, 1500);
  assert.throws(() => decideBudget(payload, { decision: "Aprovado", name: "A" }, "2026-12-16", "2026-12-16T10:00:00Z"), /nome/);
  assert.throws(() => decideBudget(payload, { decision: "Aprovado", name: "Ana Souza" }, "2026-12-21", "x"), /validade/);
  const approved = decideBudget(payload, { decision: "Aprovado", name: "Ana Souza", comment: "Pode ser sexta" }, "2026-12-16", "2026-12-16T10:00:00Z");
  assert.equal(approved.decision.decision, "Aprovado");
  assert.throws(() => decideBudget(approved, { decision: "Recusado", name: "Ana Souza" }, "2026-12-16", "x"), /já foi aprovado/);
  // Mesma versão mantém o aceite; orçamento alterado depois exige novo aceite.
  assert.equal(budgetLinkPayload(budget, { id: "polartech-principal", name: "PolarTech" }, "t".repeat(32), approved).decision?.name, "Ana Souza");
  assert.equal(budgetLinkPayload(budget, { id: "other-company", name: "Outra" }, "t".repeat(32), approved).decision, undefined);
  assert.equal(budgetLinkPayload({ ...budget, value: 1800 }, { id: "p", name: "P" }, "t".repeat(32), approved).decision, undefined);
  assert.notEqual(budgetVersion(budget), budgetVersion({ ...budget, endDate: "2026-12-31" }));
});

test("validade, conversão e motivos de perda", () => {
  assert.deepEqual(budgetExpiry({ endDate: "2026-12-18", status: "Enviado" }, "2026-12-16"), { label: "Vence em 2 dias", tone: "warning" });
  assert.equal(budgetExpiry({ endDate: "2026-12-10", status: "Enviado" }, "2026-12-16").tone, "danger");
  assert.equal(budgetExpiry({ endDate: "2026-12-10", status: "Aprovado" }, "2026-12-16"), null);
  const funnel = budgetFunnel([
    { date: "2026-12-02", status: "Aprovado", value: 1000 }, { date: "2026-12-03", status: "Perdido", value: 500, lossReason: "Preço" },
    { date: "2026-12-04", status: "Perdido", value: 300, lossReason: "Preço" }, { date: "2026-12-05", status: "Enviado", value: 200 },
    { date: "2026-12-06", status: "Em elaboração", value: 999 }, { date: "2026-11-30", status: "Aprovado", value: 9999 },
  ], "2026-12-01");
  assert.equal(funnel.sent, 4); assert.equal(funnel.won, 1); assert.equal(funnel.lost, 2); assert.equal(funnel.rate, 33);
  assert.deepEqual(funnel.reasons, [["Preço", 2]]); assert.equal(funnel.openValue, 200);
});
