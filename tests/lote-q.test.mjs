import test from "node:test";
import assert from "node:assert/strict";
import { customerHistory, dayClosingSummary } from "../lib/field-day-summary.ts";

test("últimos atendimentos do cliente priorizam o mesmo endereço e excluem cancelada e futura", () => {
  const current = { id: "OS-9", customerHistoryGroup:"C-1", client: "José Silva", address: "Rua A, 1", date: "2026-12-16" };
  const orders = [current,
    { id: "OS-1", customerHistoryGroup:"C-1", client: "JOSÉ SILVA", address: "Rua B, 2", date: "2026-11-01", status: "Concluída" },
    { id: "OS-2", customerHistoryGroup:"C-1", client: "José Silva", address: "Rua A, 1", date: "2026-03-01", status: "Concluída" },
    { id: "OS-3", customerHistoryGroup:"C-1", client: "José Silva", address: "Rua A, 1", date: "2026-10-01", status: "Cancelada" },
    { id: "OS-4", customerHistoryGroup:"C-1", client: "José Silva", address: "Rua A, 1", date: "2027-01-10", status: "Agendada" },
    { id: "OS-5", customerHistoryGroup:"C-2", client: "José Silva", date: "2026-12-01", status: "Concluída" }];
  assert.deepEqual(customerHistory(orders, current).map(o => o.id), ["OS-2", "OS-1"]);
  assert.deepEqual(customerHistory(orders, { id: "x", client: "" }), []);
  assert.deepEqual(customerHistory(orders, { ...current, customerHistoryGroup:undefined }), []);
  assert.deepEqual(customerHistory([...orders,{id:"legacy",client:"José Silva",date:"2026-12-15",address:"Rua A, 1"}],current).map(o=>o.id),["OS-2","OS-1"]);
});

test("resumo do dia soma materiais e serviços só das concluídas de hoje", () => {
  const s = dayClosingSummary([
    { id: "A", date: "2026-12-16", status: "Concluída", appliedMaterials: [{ name: "Gás R410", quantity: 0.5 }, { name: "Fita", quantity: 1 }], appliedServices: [{ name: "Limpeza", quantity: 1 }] },
    { id: "B", date: "2026-12-16", status: "Concluída", appliedMaterials: [{ name: "Gás R410", quantity: 0.75 }, { name: "x", quantity: -1 }] },
    { id: "C", date: "2026-12-16", status: "Em andamento", appliedMaterials: [{ name: "Fita", quantity: 9 }] },
    { id: "D", date: "2026-12-16", status: "Cancelada" },
    { id: "E", date: "2026-12-15", status: "Concluída", appliedMaterials: [{ name: "Fita", quantity: 9 }] }], "2026-12-16");
  assert.equal(s.total, 3); assert.equal(s.concluded, 2); assert.deepEqual(s.pending, ["C"]);
  assert.deepEqual(s.materials, [{ name: "Gás R410", quantity: 1.25 }, { name: "Fita", quantity: 1 }]);
  assert.deepEqual(s.services, [{ name: "Limpeza", quantity: 1 }]);
});
