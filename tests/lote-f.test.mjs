import test from "node:test";
import assert from "node:assert/strict";
import { predictivePurchaseList, stockConsumption } from "../lib/predictive-stock-derivation.ts";
import { orderMarginReport } from "../lib/order-margin.ts";
import { monthlyDre } from "../lib/monthly-dre.ts";

const now = new Date("2026-12-16T12:00:00Z");
test("sugestão de compra usa estoque mínimo, OS em aberto e consumo dos últimos 90 dias", () => {
  const products = [{ id: "COBRE", name: "Cobre 3/8", kind: "Produto", stockCurrent: 10, stockMin: 5 }, { id: "SV", name: "Limpeza", kind: "Serviço" }];
  const book = [{ productId: "COBRE", quantity: -30, createdAt: "2026-11-20T10:00:00Z" }, { productId: "COBRE", quantity: -60, createdAt: "2026-05-01T10:00:00Z" }, { productId: "COBRE", quantity: 50, createdAt: "2026-11-21T10:00:00Z" }];
  assert.equal(Math.round(stockConsumption(book, now).get("COBRE") * 90), 30);
  const orders = [{ status: "Agendada", catalogItems: [{ id: "COBRE", quantity: 2 }] }, { status: "Concluída", catalogItems: [{ id: "COBRE", quantity: 100 }] }];
  const [row] = predictivePurchaseList(products, orders, [], book, now);
  assert.equal(row.productId, "COBRE");
  assert.equal(row.suggestedPurchase, 7); // 10 - 2 agendado - 10 de consumo = -2 → mínimo 5 → compra 7
  assert.equal(row.status, "critical");
});

test("margem por OS desconta o custo médio do material", () => {
  const report = orderMarginReport([
    { id: "A", status: "Concluída", date: "2026-12-10", total: 300, catalogItems: [{ id: "COBRE", quantity: 2, price: 50 }, { id: "SV", quantity: 1, price: 200 }] },
    { id: "B", status: "Concluída", date: "2026-12-11", total: 100, travelCost: 80 },
    { id: "C", status: "Agendada", date: "2026-12-12", total: 999 },
  ], [{ id: "COBRE", kind: "Produto", averageCost: 30 }, { id: "SV", kind: "Serviço" }], "2026-12-01");
  assert.deepEqual(report.rows.map(r => [r.id, r.profit, r.margin]), [["B", 20, 20], ["A", 240, 80]]);
  assert.equal(report.revenue, 400); assert.equal(report.margin, 65);
});

test("DRE mensal por categoria em regime de caixa, sem estornos", () => {
  const dre = monthlyDre([
    { transactionType: "Receber", category: "Serviços", settlementHistory: [{ id: "s1", value: 500, paymentDate: "2026-12-05" }, { id: "s2", value: 100, paymentDate: "2026-11-05" }], reversalHistory: [{ settlementId: "s2" }] },
    { transactionType: "Pagar", category: "Combustível", settlementHistory: [{ id: "p1", value: 120, paymentDate: "2026-12-06" }] },
  ], now, 3);
  assert.deepEqual(dre.months, ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(dre.revenue, [0, 0, 500]); assert.deepEqual(dre.expense, [0, 0, 120]); assert.deepEqual(dre.result, [0, 0, 380]);
  assert.equal(dre.lines[0].label, "Serviços");
});

test("comissões do mês e margem usam a conta a receber quando a OS não tem total", async () => {
  const { monthlyCommissions } = await import("../lib/commissions.ts");
  const rows = monthlyCommissions({
    orders: [{ id: "#1", tech: "Kaio", status: "Concluída", date: "2026-12-05" }, { id: "#2", tech: "Kaio", status: "Concluída", date: "2026-12-06", total: 500 }, { id: "#3", tech: "Não definido", status: "Concluída", date: "2026-12-06", total: 900 }],
    sales: [{ seller: "Bruna", status: "Pedido confirmado", date: "2026-12-07", value: 1000 }],
    employees: [{ name: "Kaio", commissionPercent: 10, commission: 1500 }],
    financial: [{ serviceOrderId: "#1", value: 1349.97, status: "Em aberto" }],
    month: "2026-12",
  });
  assert.deepEqual(rows.map(r => [r.person, r.base, r.commission, r.missingRate]), [["Kaio", 1849.97, 185, false], ["Bruna", 1000, 0, true]]);
  const report = orderMarginReport([{ id: "#1", status: "Concluída", date: "2026-12-05", catalogItems: [{ id: "SV", price: 0 }] }], [{ id: "SV", kind: "Serviço" }], "2026-12-01", [{ serviceOrderId: "#1", value: 1349.97 }]);
  assert.equal(report.revenue, 1349.97);
});
