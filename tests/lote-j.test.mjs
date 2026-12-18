import test from "node:test";
import assert from "node:assert/strict";
import { prepareOperationalState } from "../lib/operational-ledger.ts";
import { serviceIndicators, parseDay } from "../lib/service-indicators.ts";
import { holidayName } from "../lib/brazil-holidays.ts";

const actor = { username: "tiago", displayName: "Tiago", can: () => true };
test("servidor conta reagendamentos com de/para e motivo", () => {
  const base = { _revision: 1, customers: [], moduleRecords: {}, serviceOrders: [{ id: "#OS-1", client: "A", service: "Limpeza", status: "Agendada", date: "2026-12-10", tech: "Kaio" }] };
  const moved = prepareOperationalState(base, { ...base, serviceOrders: [{ ...base.serviceOrders[0], date: "2026-12-18", changeReason: "Cliente viajou" }] }, actor, "2026-12-16T10:00:00Z");
  const order = moved.serviceOrders[0];
  assert.equal(order.rescheduleCount, 1);
  assert.deepEqual(order.rescheduleHistory[0], { from: "2026-12-10", to: "2026-12-18", at: "2026-12-16T10:00:00Z", by: "Tiago", reason: "Cliente viajou" });
  const same = prepareOperationalState(moved, { ...moved, serviceOrders: [{ ...order, rescheduleCount: 0, rescheduleHistory: [] , service: "Limpeza completa" }] }, actor, "2026-12-16T11:00:00Z");
  assert.equal(same.serviceOrders[0].rescheduleCount, 1, "o cliente não zera a contagem");
});

test("indicadores de atendimento e feriados", () => {
  assert.equal(parseDay("13/08/2026, 15:44:22"), "2026-08-13");
  const result = serviceIndicators([
    { status: "Concluída", date: "2026-12-10", createdAt: "05/12/2026, 10:00:00" },
    { status: "Concluída", date: "2026-12-12", createdAt: "2026-12-11T10:00:00Z", rescheduleCount: 1 },
    { status: "Agendada", date: "2026-12-20", rescheduleCount: 2 },
  ], "2026-12");
  assert.deepEqual(result, { cancelled: 0, cancelReasons: [], concluded: 2, averageLeadDays: 3, firstVisitRate: 50, rescheduled: 2 });
  assert.deepEqual(serviceIndicators([{ status: "Cancelada", date: "2026-12-01", cancellationReason: "Cliente desistiu" }, { status: "Cancelada", date: "2026-12-02", cancellationReason: "Cliente desistiu" }], "2026-12").cancelReasons, [["Cliente desistiu", 2]]);
  assert.equal(holidayName("2026-12-25"), "Natal");
  assert.equal(holidayName("2026-04-03"), "Sexta-feira Santa");
  assert.equal(holidayName("2026-12-16"), null);
});

test("juros e multa do atraso e recibo por extenso", async () => {
  const { lateCharges } = await import("../lib/late-charges.ts");
  const { amountInWords, receiptHtml } = await import("../lib/receipt-document.ts");
  assert.equal(lateCharges(1000, "2026-12-20", "2026-12-16"), null);
  assert.deepEqual(lateCharges(1000, "2026-11-16", "2026-12-16"), { days: 30, fine: 20, interest: 10, updated: 1030 });
  assert.equal(amountInWords(1349.97), "mil trezentos e quarenta e nove reais e noventa e sete centavos");
  assert.equal(amountInWords(1200000), "um milhão e duzentos mil reais");
  assert.equal(amountInWords(1000000), "um milhão de reais");
  assert.equal(amountInWords(1), "um real");
  assert.equal(amountInWords(100), "cem reais");
  assert.equal(amountInWords(2500.5), "dois mil e quinhentos reais e cinquenta centavos");
  const html = receiptHtml({ company: { name: "PolarTech" }, record: { client: "<b>Ana</b>", name: "OS 1" }, settlement: { id: "abc", value: 10, paymentDate: "2026-12-16" } });
  assert.ok(html.includes("&lt;b&gt;Ana&lt;/b&gt;")); assert.ok(html.includes("16/12/2026"));
});

test("sazonalidade, queda de receita e PMOC em dia", async () => {
  const { monthlyOrderSeries, weeklyRevenueDrop, pmocOnTimeRate } = await import("../lib/demand-trends.ts");
  const series = monthlyOrderSeries([{ status: "Concluída", date: "2026-12-01" }, { status: "Agendada", date: "2026-12-20" }, { status: "Cancelada", date: "2026-12-02" }, { status: "Concluída", date: "2026-01-05" }], "2026-12-16", 12);
  assert.equal(series.rows.length, 12); assert.deepEqual(series.rows.at(-1), { month: "2026-12", concluded: 1, other: 1 }); assert.equal(series.peakMonth, "2026-12");
  const weekly = []; for (let w = 1; w <= 8; w++) weekly.push({ value: 1000, date: new Date(Date.parse("2026-12-16T12:00:00Z") - w * 7 * 86400000).toISOString().slice(0, 10) });
  assert.equal(weeklyRevenueDrop([...weekly, { value: 200, date: "2026-12-15" }], "2026-12-16").drop, 80);
  assert.equal(weeklyRevenueDrop([...weekly, { value: 900, date: "2026-12-15" }], "2026-12-16"), null);
  assert.equal(weeklyRevenueDrop([{ value: 0, date: "2026-12-15" }], "2026-12-16"), null);
  assert.equal(pmocOnTimeRate(["Em dia", "Vencida", "Em dia", "Em dia"]), 75);
});
