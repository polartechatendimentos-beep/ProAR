import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { applyBudgetOption, budgetAwaitsOptionChoice, budgetOptionsOf, budgetOptionsProblem, budgetOptionsSummary, buildBudgetOptions, emptyTierDrafts, hasBudgetOptions, recommendedBudgetOption, tierDraftsFromRecord } from "../lib/budget-options.ts";
import { budgetLinkPayload, budgetVersion, decideBudget } from "../lib/budget-link.ts";

const item = (description, unitValue, extra = {}) => ({ id: description, description, quantity: 1, unitValue, kind: "Serviço", ...extra });
const drafts = () => {
  const tiers = emptyTierDrafts();
  tiers[0].items = [item("Limpeza simples", 250)];
  tiers[1] = { ...tiers[1], title: "Limpeza completa", description: "Com higienização", items: [item("Limpeza completa", 400)] };
  tiers[2].items = [item("Limpeza completa", 400), item("Contrato semestral", 300, { discountPercent: 10 }), item("Deslocamento", 30, { kind: "Custo adicional" })];
  return tiers;
};
const optionsBudget = () => {
  const quoteOptions = buildBudgetOptions(drafts(), 20, 0);
  return applyBudgetOption({ id: "ORC-9", client: "Clínica Sol", endDate: "2026-12-31", date: "2026-12-21", status: "Enviado", quoteOptions, recommendedOption: "melhor" });
};

test("opções: totais por opção, desconto geral em cada uma e validação", () => {
  const options = buildBudgetOptions(drafts(), 20, 5);
  assert.deepEqual(options.map(option => [option.id, option.label, option.subtotal, option.value]), [["bom", "Bom", 250, 235], ["melhor", "Melhor", 400, 385], ["otimo", "Ótimo", 700, 685]]);
  assert.equal(options[1].title, "Limpeza completa");
  assert.equal(options[0].title, undefined);
  assert.equal(budgetOptionsProblem(options), null);
  assert.match(budgetOptionsProblem(options.slice(0, 1)), /pelo menos duas/);
  const same = emptyTierDrafts(); same[0].items = [item("A", 100)]; same[1].items = [item("B", 100)];
  assert.match(budgetOptionsProblem(buildBudgetOptions(same, 0, 0)), /mesmo total/);
  // Opção sem itens fica de fora.
  const partial = drafts(); partial[2].items = [];
  assert.equal(buildBudgetOptions(partial, 0, 0).length, 2);
});

test("registro aponta para a recomendada até o cliente escolher", () => {
  const budget = optionsBudget();
  assert.ok(hasBudgetOptions(budget));
  assert.equal(recommendedBudgetOption(budget), "melhor");
  assert.equal(budget.value, 380);
  assert.equal(budget.purchaseItems[0].description, "Limpeza completa");
  assert.equal(budget.chosenOption, undefined);
  assert.ok(budgetAwaitsOptionChoice(budget));
  const chosen = applyBudgetOption(budget, "otimo");
  assert.equal(chosen.chosenOption, "otimo");
  assert.equal(chosen.value, 680);
  assert.equal(chosen.purchaseItems.length, 3);
  assert.equal(budgetAwaitsOptionChoice(chosen), false);
  // Reaplicar sem opção mantém a escolha que ainda existe.
  assert.equal(applyBudgetOption(chosen).chosenOption, "otimo");
  assert.throws(() => applyBudgetOption(budget, "premium"), /não encontrada/);
  assert.equal(budgetOptionsSummary(budget).split(" • ").length, 3);
  // Recomendada inválida cai para "Melhor"; sem "Melhor", para a primeira.
  assert.equal(recommendedBudgetOption({ ...budget, recommendedOption: "xx" }), "melhor");
  assert.equal(recommendedBudgetOption({ quoteOptions: budgetOptionsOf(budget).filter(option => option.id !== "melhor") }), "bom");
});

test("registros antigos sem opções continuam iguais", () => {
  const old = { id: "ORC-1", value: 1500, purchaseItems: [item("Instalação", 1500)] };
  assert.equal(hasBudgetOptions(old), false);
  assert.equal(budgetAwaitsOptionChoice(old), false);
  assert.equal(applyBudgetOption(old), old);
  assert.deepEqual(tierDraftsFromRecord(old).map(draft => draft.items.length), [0, 0, 0]);
  assert.equal(budgetLinkPayload(old, { id: "p", name: "P" }, "t".repeat(32)).options, undefined);
});

test("editor reabre as opções salvas", () => {
  const reopened = tierDraftsFromRecord(optionsBudget());
  assert.deepEqual(reopened.map(draft => [draft.id, draft.items.length]), [["bom", 1], ["melhor", 1], ["otimo", 3]]);
  assert.equal(reopened[1].description, "Com higienização");
});

test("link público: cliente escolhe uma opção para aprovar", () => {
  const budget = optionsBudget();
  const payload = budgetLinkPayload(budget, { id: "polartech-principal", name: "PolarTech" }, "t".repeat(32));
  assert.deepEqual(payload.options.map(option => [option.id, option.total, option.items.length]), [["bom", 230, 1], ["melhor", 380, 1], ["otimo", 680, 2]]);
  assert.equal(payload.recommendedOption, "melhor");
  assert.throws(() => decideBudget(payload, { decision: "Aprovado", name: "Ana Souza" }, "2026-12-21", "2026-12-21T10:00:00Z"), /Escolha uma das opções/);
  assert.throws(() => decideBudget(payload, { decision: "Aprovado", name: "Ana Souza", option: "premium" }, "2026-12-21", "x"), /Escolha uma das opções/);
  const approved = decideBudget(payload, { decision: "Aprovado", name: "Ana Souza", option: "otimo" }, "2026-12-21", "2026-12-21T10:00:00Z");
  assert.deepEqual([approved.decision.optionId, approved.decision.optionLabel, approved.decision.optionTotal], ["otimo", "Ótimo", 680]);
  // Recusa não exige opção.
  assert.equal(decideBudget(payload, { decision: "Recusado", name: "Ana Souza" }, "2026-12-21", "x").decision.optionId, undefined);
  // Aplicar a escolha no painel não muda a versão: o aceite continua valendo ao gerar o link de novo.
  const applied = applyBudgetOption(budget, "otimo");
  assert.equal(budgetVersion(applied), budgetVersion(budget));
  assert.equal(budgetLinkPayload(applied, { id: "p", name: "P" }, "t".repeat(32), approved).decision?.optionId, "otimo");
  // Mudar uma opção depois do aceite exige novo aceite.
  const changed = { ...budget, quoteOptions: budgetOptionsOf(budget).map(option => option.id === "bom" ? { ...option, value: 260 } : option) };
  assert.equal(budgetLinkPayload(changed, { id: "p", name: "P" }, "t".repeat(32), approved).decision, undefined);
});

test("painel e conversão conhecem as opções", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const publicPage = await readFile(new URL("../app/orcamento/[token]/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("Oferecer opções"));
  assert.ok(page.includes("budgetAwaitsOptionChoice(budget)"), "conversão bloqueada até a escolha");
  assert.ok(publicPage.includes("Escolha uma opção"));
  assert.ok(publicPage.includes("Aprovar opção"));
});

console.log("budget-options.test.mjs: ok");
