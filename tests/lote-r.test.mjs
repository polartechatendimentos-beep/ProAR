import test from "node:test";
import assert from "node:assert/strict";
import { budgetDiscountCheck, installmentPlan, installmentText } from "../lib/budget-pricing.ts";

test("alerta de desconto acima do limite e total abaixo do custo", () => {
  const catalog = [{ id: "P1", averageCost: 900 }, { id: "P2" }];
  const cart = [{ kind: "Produto", productId: "P1", quantity: 1, unitValue: 1000, discountPercent: 5 }, { kind: "Serviço", quantity: 1, unitValue: 500 }, { kind: "Produto", productId: "P2", quantity: 1, unitValue: 0 }];
  const ok = budgetDiscountCheck(cart, catalog, 0, 0);
  assert.equal(ok.discountPercent, 3.33); assert.equal(ok.warnings.length, 0); assert.equal(ok.margin, 37.93); assert.equal(ok.missingCost, 1);
  const bad = budgetDiscountCheck(cart, catalog, 600, 0, 8);
  assert.equal(bad.total, 850);
  assert.deepEqual(bad.warnings.map(w => w.tone), ["red", "amber"]);
  assert.match(bad.warnings[1].text, /limite de 8% do cliente/);
});

test("parcelas sem juros fecham o total e com juros usam a tabela Price", () => {
  const p = installmentPlan(1000, 3);
  assert.deepEqual([p.value, p.first, p.total, p.interest], [333.33, 333.34, 1000, 0]);
  assert.match(installmentText(p, 0), /1ª de R\$\s333,34 e 2x de R\$\s333,33 sem juros/);
  const j = installmentPlan(1000, 2, 2);
  assert.equal(j.value, 515.04); assert.ok(j.interest > 0);
  assert.equal(installmentPlan(0, 5).total, 0);
});
