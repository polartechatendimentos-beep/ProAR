import test from "node:test";
import assert from "node:assert/strict";
import { applyOperationalCommand, prepareOperationalState } from "../lib/operational-ledger.ts";

const actor = { username: "tiago", displayName: "Tiago", can: () => true };
const base = { _revision: 1, customers: [], serviceOrders: [], moduleRecords: { Financeiro: [{ id: "FIN-1", name: "Conta out", transactionType: "Receber", value: 100, dueDate: "2026-10-10", competenceDate: "2026-10-01", status: "Em aberto" }] } };

test("fechar período bloqueia alterações e lançamentos até o mês fechado", () => {
  const closed = applyOperationalCommand(base, { idempotencyKey: "close-oct-2026", action: "period-close", data: { closedThrough: "2026-10" } }, actor, "2026-12-16T12:00:00Z").state;
  assert.equal(closed.moduleRecords["Fechamento financeiro"][0].closedThrough, "2026-10");
  assert.throws(() => prepareOperationalState(closed, { ...closed, moduleRecords: { ...closed.moduleRecords, Financeiro: [{ ...closed.moduleRecords.Financeiro[0], value: 150 }] } }, actor), /fechado até 10\/2026/);
  assert.throws(() => prepareOperationalState(closed, { ...closed, moduleRecords: { ...closed.moduleRecords, Financeiro: [...closed.moduleRecords.Financeiro, { id: "FIN-2", name: "Nova", transactionType: "Pagar", value: 10, dueDate: "2026-10-05", competenceDate: "2026-10-05", status: "Em aberto" }] } }, actor), /fechado/);
  assert.throws(() => prepareOperationalState(closed, { ...closed, moduleRecords: { ...closed.moduleRecords, "Fechamento financeiro": [] } }, actor), /Fechar\/Reabrir|Não exclua/);
  assert.throws(() => applyOperationalCommand(closed, { idempotencyKey: "close-dec-2026", action: "period-close", data: { closedThrough: "2026-12" } }, actor, "2026-12-16T12:00:00Z"), /encerrados/);
  assert.throws(() => applyOperationalCommand(closed, { idempotencyKey: "reopen-no-reason", action: "period-close", data: { closedThrough: "" } }, actor, "2026-12-16T12:00:00Z"), /motivo/);
  const reopened = applyOperationalCommand(closed, { idempotencyKey: "reopen-with-reason", action: "period-close", data: { closedThrough: "", reason: "Ajuste do contador" } }, actor, "2026-12-16T12:00:00Z").state;
  assert.equal(reopened.moduleRecords["Fechamento financeiro"][0].closedThrough, "");
  assert.equal(reopened.moduleRecords["Fechamento financeiro"][0].history.length, 2);
});

test("extrato do cliente e lucro por cliente", async () => {
  const { customerStatement, customerStatementHtml } = await import("../lib/customer-statement.ts");
  const { customerProfitRanking } = await import("../lib/order-margin.ts");
  const records = [
    { id: "A", name: "OS 1", client: "Ana", value: 300, settledValue: 100, dueDate: "2026-12-01", settlementHistory: [{ id: "s1", value: 100, paymentDate: "2026-12-02", method: "PIX" }] },
    { id: "B", name: "OS 2", client: "ANA", value: 200, dueDate: "2026-12-30" },
    { id: "C", name: "Fornecedor", client: "Ana", transactionType: "Pagar", value: 999, dueDate: "2026-12-01" },
    { id: "D", name: "Outro", client: "Bia", value: 50, dueDate: "2026-12-01" },
  ];
  const st = customerStatement(records, { name: "Ana" }, "2026-12-16");
  assert.equal(st.overdue, 200); assert.equal(st.toCome, 200); assert.equal(st.paidTotal, 100);
  assert.ok(customerStatementHtml({ company: "PolarTech", customer: { name: "<Ana>" }, records, todayIso: "2026-12-16" }).includes("&lt;Ana&gt;"));
  const ranking = customerProfitRanking([{ id: "1", client: "Ana", status: "Concluída", date: "2026-12-01", total: 500 }, { id: "2", client: "Ana", status: "Concluída", date: "2026-12-02", total: 300, travelCost: 100 }, { id: "3", client: "Bia", status: "Concluída", date: "2026-12-03", total: 100 }], [], "2026-01-01");
  assert.deepEqual(ranking.map(r => [r.client, r.profit, r.orders]), [["Ana", 700, 2], ["Bia", 100, 1]]);
});

test("afastamento do técnico e documentos vencendo", async () => {
  const { technicianAbsence, validAbsence } = await import("../lib/employee-absence.ts");
  const { deriveOperationalActions } = await import("../lib/action-center.ts");
  const employees = [{ id: "F1", name: "Kaio", employeeAbsences: [{ id: "a", kind: "Férias", from: "2026-12-20", to: "2027-01-05" }], employeeDocuments: [{ id: "d", name: "NR-35", kind: "NR", expiresAt: "2026-12-30" }] }];
  assert.match(technicianAbsence(employees, "kaio", "2026-12-24"), /férias de 20\/12\/2026 a 05\/01\/2027/);
  assert.equal(technicianAbsence(employees, "Kaio", "2026-12-19"), null);
  assert.equal(validAbsence({ from: "2026-12-10", to: "2026-12-01" }), "A data final deve ser igual ou depois do início.");
  const actions = deriveOperationalActions([], { "Funcionários": employees }, new Date("2026-12-16T12:00:00-03:00"));
  assert.ok(actions.some(a => a.category === "Equipe" && /NR-35/.test(a.detail)));
});
