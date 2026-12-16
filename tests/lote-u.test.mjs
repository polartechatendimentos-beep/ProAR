import test from "node:test";
import assert from "node:assert/strict";
import { abcCurve, idleStock, purchasePriceHistory, purchasePriceAlerts } from "../lib/stock-analytics.ts";

const now = new Date("2026-12-16T12:00:00Z");
const products = [
  { id: "P1", name: "Gás", cost: 100, stockCurrent: 5 },
  { id: "P2", name: "Fita", cost: 10, stockCurrent: 50 },
  { id: "P3", name: "Tubo", cost: 20, stockCurrent: 3 },
  { id: "P4", name: "Velho", cost: 50, stockCurrent: 2 },
  { id: "S1", name: "Serviço", kind: "Serviço", cost: 1, stockCurrent: 1 }];
const book = [
  { productId: "P1", quantity: -10, createdAt: "2026-11-01" },
  { productId: "P2", quantity: -15, createdAt: "2026-10-01" },
  { productId: "P3", quantity: -2, createdAt: "2026-09-01" },
  { productId: "P3", quantity: -5, createdAt: "2026-09-02", movementType: "Transferência" },
  { productId: "P4", quantity: -1, createdAt: "2025-01-01" },
  { productId: "P2", quantity: 100, createdAt: "2026-12-01" }];

test("curva ABC por valor consumido", () => {
  const abc = abcCurve(products, book, now);
  assert.deepEqual(abc.map(r => [r.id, r.cls, r.value]), [["P1", "A", 1000], ["P2", "B", 150], ["P3", "C", 40]]);
});

test("itens parados há mais de 180 dias", () => {
  assert.deepEqual(idleStock(products, book, now).map(r => [r.id, r.lastOut, r.value]), [["P4", "2025-01-01", 100]]);
});

test("histórico e alerta de preço de compra", () => {
  const purchases = [
    { id: "C1", status: "Recebida", date: "2026-08-01", supplier: "Frio Sul", purchaseItems: [{ id: "a", productId: "P1", unitValue: 100 }] },
    { id: "C2", status: "Recebida", date: "2026-10-01", supplier: "Frio Sul", purchaseItems: [{ id: "a", description: "gás", unitValue: 110 }] },
    { id: "C3", status: "Cancelada", date: "2026-11-01", purchaseItems: [{ id: "a", productId: "P1", unitValue: 50 }] },
    { id: "C4", status: "Aberta", date: "2026-12-10", purchaseItems: [{ id: "x", productId: "P1", unitValue: 130 }, { id: "y", productId: "P2", unitValue: 99 }] }];
  assert.deepEqual(purchasePriceHistory(products[0], purchases).map(h => h.purchaseId), ["C4", "C2", "C1"]);
  assert.deepEqual(purchasePriceAlerts(purchases[3], purchases, products), [{ itemId: "x", description: "Gás", unitValue: 130, average: 105, percent: 23.8 }]);
});
