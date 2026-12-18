import test from "node:test";
import assert from "node:assert/strict";
import { applyOperationalCommand } from "../lib/operational-ledger.ts";
const admin = { username:"fin.test", displayName:"Financeiro", can:()=>true };
const viewer = { username:"viewer", can:p=>p==="financeiro.visualizar" };
const state = () => ({ customers:[{ id:"CLI-1", name:"Condomínio Central" }], serviceOrders:[], moduleRecords:{ Financeiro:[], "Razão financeiro":[] } });
const data = (extra={}) => ({ customerId:"CLI-1", reference:"PMOC 2027", firstDue:"2027-01-31", endDate:"2027-12-31", amountCents:45000, intervalMonths:1, count:12, ...extra });
const cmd = (extra={}, key=crypto.randomUUID()) => ({ action:"recurring", recordId:"CTR-2027-01", data:data(extra), idempotencyKey:key });

test("contrato recorrente gera parcelas a receber com vencimento ajustado ao fim do mês", () => {
  const next = applyOperationalCommand(state(), cmd(), admin, "2026-12-14T12:00:00Z").state;
  const titles = next.moduleRecords.Financeiro;
  assert.equal(titles.length, 12);
  assert.equal(titles[0].id, "FIN-CTR-CTR-2027-01-01");
  assert.equal(titles[1].dueDate, "2027-02-28");
  assert.equal(titles[0].value, 450);
  assert.equal(titles[0].transactionType, "Receber");
  assert.equal(titles[11].name, "Conta a receber • PMOC 2027 • 12/12");
});

test("repetir o mesmo contrato não duplica parcelas", () => {
  const first = applyOperationalCommand(state(), cmd(), admin, "2026-12-14T12:00:00Z").state;
  assert.throws(() => applyOperationalCommand(first, cmd(), admin, "2026-12-14T12:01:00Z"), /já foram geradas/);
});

test("exige permissão, cliente cadastrado e dados válidos", () => {
  assert.throws(() => applyOperationalCommand(state(), cmd(), viewer), error => error.status === 403);
  assert.throws(() => applyOperationalCommand(state(), cmd({ customerId:"X" }), admin), /cliente cadastrado/);
  assert.throws(() => applyOperationalCommand(state(), cmd({ intervalMonths:5 }), admin), /periodicidade/);
});
