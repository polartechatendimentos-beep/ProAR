import test from "node:test";
import assert from "node:assert/strict";
import { averagePaymentTerms, breakEven } from "../lib/finance-indicators.ts";

const now = new Date("2026-12-16T12:00:00Z");

test("prazo médio ponderado por valor e sem baixas estornadas", () => {
  const records = [
    { transactionType: "Receber", date: "2026-11-01", settlementHistory: [{ id: "a", paymentDate: "2026-11-11", value: 100 }, { id: "b", paymentDate: "2026-12-01", value: 300 }] },
    { transactionType: "Receber", date: "2026-10-01", settlementHistory: [{ id: "c", paymentDate: "2026-10-02", value: 999 }], reversalHistory: [{ settlementId: "c" }] },
    { transactionType: "Pagar", date: "2026-11-01", settlementHistory: [{ id: "d", paymentDate: "2026-11-06", value: 50 }] },
    { transactionType: "Pagar", date: "2025-01-01", settlementHistory: [{ id: "e", paymentDate: "2025-02-01", value: 50 }] }];
  const t = averagePaymentTerms(records, now);
  assert.deepEqual(t.receive, { days: 25, count: 2 });
  assert.deepEqual(t.pay, { days: 5, count: 1 });
  assert.equal(t.gap, 20);
});

test("ponto de equilíbrio pelos meses fechados", () => {
  const pay = (category, value) => ["2026-09-10", "2026-10-10", "2026-11-10"].map((d, i) => ({ transactionType: "Pagar", category, settlementHistory: [{ id: `${category}${i}`, paymentDate: d, value }] }));
  const records = [
    ...["2026-09-10", "2026-10-10", "2026-11-10"].map((d, i) => ({ transactionType: "Receber", category: "Serviços", settlementHistory: [{ id: `r${i}`, paymentDate: d, value: 20000 }] })),
    ...pay("Aluguel", 3000), ...pay("Salários", 6000), ...pay("Compra de materiais", 5000),
    { transactionType: "Receber", category: "Serviços", settlementHistory: [{ id: "dez", paymentDate: "2026-12-05", value: 99999 }] }];
  const b = breakEven(records, now);
  assert.deepEqual(b.months, ["2026-09", "2026-10", "2026-11"]);
  assert.equal(b.fixed, 9000); assert.equal(b.variableShare, 25); assert.equal(b.breakEven, 12000);
  assert.equal(breakEven([], now).breakEven, null);
});
