import test from "node:test";
import assert from "node:assert/strict";
import { pmocVisitOrderSeed } from "../lib/pmoc-visit-monitor.ts";
const plan = { id:"P1", client:"UBS Central", customerId:"C1", name:"PMOC UBS", unit:"Unidade 1", sector:"Recepção", periodicity:"Mensal", equipmentIds:["E1","E2"] };

test("visita vencida vira OS urgente para hoje", () => {
  const seed = pmocVisitOrderSeed(plan, "2026-12-01", "2026-12-14");
  assert.equal(seed.date, "2026-12-14");
  assert.equal(seed.priority, "Urgente");
  assert.equal(seed.serviceType, "Manutenção preventiva");
  assert.match(seed.description, /Prevista para 01\/12\/2026/);
  assert.match(seed.description, /Local: Unidade 1 • Recepção/);
  assert.match(seed.description, /Equipamentos do plano: 2/);
});

test("visita futura usa a data prevista; plano sem cliente não gera OS", () => {
  assert.equal(pmocVisitOrderSeed(plan, "2026-12-20", "2026-12-14").date, "2026-12-20");
  assert.equal(pmocVisitOrderSeed(plan, "2026-12-20", "2026-12-14").priority, "Normal");
  assert.equal(pmocVisitOrderSeed({ ...plan, client:"", customerId:undefined }, "2026-12-20", "2026-12-14"), null);
});
