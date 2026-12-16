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
  assert.deepEqual(result, { concluded: 2, averageLeadDays: 3, firstVisitRate: 50, rescheduled: 2 });
  assert.equal(holidayName("2026-12-25"), "Natal");
  assert.equal(holidayName("2026-04-03"), "Sexta-feira Santa");
  assert.equal(holidayName("2026-12-16"), null);
});
