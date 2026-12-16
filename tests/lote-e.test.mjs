import test from "node:test";
import assert from "node:assert/strict";
import { isWaitingOnThirdParty, duplicateOrderItems } from "../lib/order-guards.ts";
import { matchesServiceOrderFilter } from "../lib/dashboard-order-filters.ts";
import { autoDistributionPlan, autoClosePlan } from "../lib/chatdesk-auto-distribution.ts";
import { validateServiceLevel } from "../lib/chatdesk-service-level.ts";
import { deriveOperationalActions } from "../lib/action-center.ts";

test("OS aguardando peça ou cliente não conta como atrasada", () => {
  assert.equal(isWaitingOnThirdParty("Aguardando peça"), true);
  assert.equal(isWaitingOnThirdParty("Aguardando retorno"), true);
  assert.equal(isWaitingOnThirdParty("Agendada"), false);
  const late = { id: "1", status: "Agendada", date: "2026-12-01" }, waiting = { id: "2", status: "Aguardando peça", date: "2026-12-01" };
  assert.equal(matchesServiceOrderFilter(late, "Atrasadas", "2026-12-16"), true);
  assert.equal(matchesServiceOrderFilter(waiting, "Atrasadas", "2026-12-16"), false);
  assert.equal(matchesServiceOrderFilter(waiting, "Aguardando terceiros", "2026-12-16"), true);
});

test("item repetido e OS concluída sem valor viram pendência", () => {
  assert.deepEqual(duplicateOrderItems({ catalogItems: [{ id: "R22", name: "Recarga R22" }, { id: "R22", name: "Recarga R22" }, { id: "L", name: "Limpeza" }] }), ["Recarga R22"]);
  const actions = deriveOperationalActions([
    { id: "A", client: "C", service: "Visita", status: "Concluída" },
    { id: "B", client: "C", service: "Visita", status: "Concluída", noCharge: true },
    { id: "C", client: "C", service: "Visita", status: "Concluída", total: 100 },
    { id: "D", client: "C", status: "Concluída", catalogItems: [{ id: "x" }, { id: "x" }], total: 50 },
  ], {}, new Date("2026-12-16T12:00:00-03:00"));
  assert.ok(actions.some(a => a.id === "order-no-value-A" && a.tone === "red"));
  assert.ok(!actions.some(a => a.id === "order-no-value-B" || a.id === "order-no-value-C"));
  assert.ok(actions.some(a => a.id === "order-duplicate-D"));
});

test("distribuição e encerramento automáticos só com a opção ligada", () => {
  const settings = validateServiceLevel({ agents: [{ username: "bruna", sectors: ["Financeiro"] }], autoDistribute: true, autoCloseDays: 3 });
  assert.equal(settings.autoDistribute, true); assert.equal(settings.autoCloseDays, 3);
  assert.throws(() => validateServiceLevel({ autoCloseDays: 90 }));
  const now = Date.parse("2026-12-16T15:00:00Z");
  const waiting = { phone: "1", sector: "Financeiro", stage: "Novo contato", assignee: "", botPaused: true, optOut: false, messages: [{ id: "m", direction: "in", text: "boleto", at: "2026-12-16T13:00:00Z" }], requests: [], updatedAt: "" };
  const withBot = { ...waiting, phone: "2", botPaused: false };
  const plan = autoDistributionPlan([waiting, withBot], now, settings, true);
  assert.deepEqual(plan.map(p => [p.phone, p.username]), [["1", "bruna"]]);
  assert.equal(autoDistributionPlan([waiting], now, { ...settings, autoDistribute: false }, true).length, 0);
  const stale = { ...waiting, phone: "3", messages: [{ id: "o", direction: "out", text: "orçamento", at: "2026-12-10T10:00:00Z" }] };
  const fresh = { ...stale, phone: "4", messages: [{ id: "o", direction: "out", text: "ok", at: "2026-12-15T10:00:00Z" }] };
  assert.deepEqual(autoClosePlan([stale, fresh, waiting], now, settings), ["3"]);
  assert.deepEqual(autoClosePlan([stale], now, { ...settings, autoCloseDays: 0 }), []);
});
