import test from "node:test";
import assert from "node:assert/strict";
import { adjustPrice, priceAdjustmentPlan, lastPurchaseCost } from "../lib/price-adjustment.ts";

test("reajuste em lote com arredondamento e histórico", () => {
  assert.equal(adjustPrice(100, 8), 108);
  assert.equal(adjustPrice(99.99, 10), 109.99);
  assert.equal(adjustPrice(100, 8, 0.9), 108.9);
  assert.equal(adjustPrice(108.95, 0, 0.9), 109.9);
  assert.equal(adjustPrice(100, -5, 0), 95);
  const plan = priceAdjustmentPlan([
    { id: "P1", kind: "Produto", name: "Filtro", value: 50 },
    { id: "P2", kind: "Produto", name: "Velho", value: 10, status: "Inativo" },
    { id: "S1", kind: "Serviço", name: "Limpeza", value: 0 },
    { id: "S2", kind: "Serviço", name: "Instalação", value: 400, priceHistory: [{ at: "x", field: "value", from: 1, to: 2, reason: "a" }] }], 10, "Janeiro", "2026-12-16T00:00:00Z");
  assert.deepEqual(plan.map(i => [i.after.id, i.after.value]), [["P1", 55], ["S2", 440]]);
  assert.equal(plan[1].after.priceHistory.length, 2);
  assert.equal(plan[1].after.priceHistory[0].from, 400);
  assert.deepEqual(priceAdjustmentPlan([{ id: "P1", kind: "Produto", value: 50 }], 0, "x", "t"), []);
  assert.deepEqual(priceAdjustmentPlan([{ id: "P1", kind: "Produto", value: 50 }], -95, "x", "t"), []);
});

test("custo da última compra recebida", () => {
  const product = { id: "P1", name: "Gás R410A" };
  const purchases = [
    { id: "C1", status: "Recebida", date: "2026-10-01", purchaseItems: [{ productId: "P1", unitValue: 300 }] },
    { id: "C2", status: "Recebida", date: "2026-11-20", purchaseItems: [{ description: "GAS R410A", unitValue: 320.5 }] },
    { id: "C3", status: "Aberta", date: "2026-12-10", purchaseItems: [{ productId: "P1", unitValue: 999 }] }];
  assert.deepEqual(lastPurchaseCost(product, purchases), { cost: 320.5, date: "2026-11-20", purchaseId: "C2" });
  assert.equal(lastPurchaseCost({ id: "X", name: "Nada" }, purchases), null);
});
