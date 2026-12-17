import test from "node:test";
import assert from "node:assert/strict";
import { reworkReport, refrigerantUsage, requestHeatmap } from "../lib/service-quality.ts";

test("retrabalho por técnico e tipo em até 30 dias", () => {
  const r = reworkReport([
    { id: "A", client: "Ana", status: "Concluída", date: "2026-11-01", tech: "Pedro", service: "Instalação" },
    { id: "B", client: "ana", status: "Agendada", date: "2026-11-20", service: "Retorno - vazamento" },
    { id: "C", client: "Bia", status: "Concluída", date: "2026-11-01", tech: "Pedro", service: "Limpeza" },
    { id: "D", client: "Bia", status: "Concluída", date: "2026-12-20", service: "Corretiva" },
    { id: "E", client: "Caio", status: "Concluída", date: "2026-11-05", tech: "Kaio", service: "Limpeza" },
    { id: "F", client: "Caio", status: "Cancelada", date: "2026-11-06", service: "Garantia" }], "2026-06-01");
  assert.deepEqual(r.byTech.find(x => x.name === "Pedro"), { name: "Pedro", done: 2, rework: 1, rate: 50 });
  assert.deepEqual(r.cases, [{ orderId: "A", followUpId: "B", tech: "Pedro", service: "Instalação", days: 19 }]);
});

test("gás por mês e tipo, só materiais de OS concluídas", () => {
  const u = refrigerantUsage([
    { status: "Concluída", date: "2026-11-03", catalogItems: [{ kind: "Produto", name: "Gás R410A (kg)", quantity: 0.5 }, { kind: "Produto", name: "Fita", quantity: 1 }, { kind: "Serviço", name: "Carga de gás", quantity: 1 }] },
    { status: "Concluída", date: "2026-11-10", catalogItems: [{ kind: "Produto", name: "Fluido R-410A", quantity: 0.25 }, { kind: "Produto", name: "Gás R22", quantity: 1 }] },
    { status: "Agendada", date: "2026-11-11", catalogItems: [{ kind: "Produto", name: "Gás R22", quantity: 9 }] }], "2026-06-01");
  assert.deepEqual(u, [{ month: "2026-11", items: [{ gas: "R-22", quantity: 1 }, { gas: "R-410A", quantity: 0.75 }] }]);
});

test("mapa de calor pelo horário local de abertura", () => {
  const h = requestHeatmap([{ createdAt: "2026-12-14T13:30:00.000Z" }, { createdAt: "14/12/2026, 10:15:00" }, { createdAt: "2026-12-14" }], "2026-06-01");
  assert.equal(h.total, 2);
  assert.equal(h.grid[1][2], 2);
});
