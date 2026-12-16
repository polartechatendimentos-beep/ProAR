import test from "node:test";
import assert from "node:assert/strict";
import { pmocMonthlyBatch } from "../lib/pmoc-visit-monitor.ts";
import { deriveOperationalActions } from "../lib/action-center.ts";

test("PMOC: gera só visitas do mês sem OS aberta vinculada", () => {
  const base = { periodicity: "Mensal", status: "Ativo", startsAt: "2026-01-01" };
  const plans = [
    { ...base, id: "P1", name: "Prefeitura", client: "Prefeitura", customerId: "C1", lastServiceAt: "2026-11-20" },
    { ...base, id: "P2", name: "Clínica", client: "Clínica", customerId: "C2", lastServiceAt: "2026-11-20", plannedVisitOrderId: "#OS-1" },
    { ...base, id: "P3", name: "Escola", client: "Escola", customerId: "C3", lastServiceAt: "2026-12-10" },
  ];
  const orders = [{ id: "#OS-1", client: "Clínica", customerId: "C2", status: "Aberta", date: "2026-12-20" }];
  const batch = pmocMonthlyBatch(plans, orders, "2026-12-16");
  assert.deepEqual(batch.map(item => item.plan.id), ["P1"]);
  assert.equal(batch[0].seed.date, "2026-12-20");
  const closed = pmocMonthlyBatch(plans, [{ ...orders[0], status: "Concluída" }], "2026-12-16");
  assert.ok(closed.some(item => item.plan.id === "P2"));
});

test("garantia da instalação perto do fim vira oportunidade", () => {
  const actions = deriveOperationalActions([], { Equipamentos: [
    { id: "EQ1", name: "Split 12k", client: "Ana", installationDate: "2025-12-30", warrantyMonths: 12 },
    { id: "EQ2", name: "Split 9k", client: "Bia", installationDate: "2026-06-01", warrantyMonths: 12 },
  ] }, new Date("2026-12-16T12:00:00-03:00"));
  assert.ok(actions.some(a => a.id === "warranty-EQ1" && /14 dias/.test(a.title)));
  assert.ok(!actions.some(a => a.id === "warranty-EQ2"));
});
