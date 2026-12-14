import test from "node:test";
import assert from "node:assert/strict";
import { prepareOperationalState } from "../lib/operational-ledger.ts";
const admin = { username:"audit.test", displayName:"Auditoria", can:()=>true };
const now = "2026-12-14T12:00:00Z";
const state = (order, financeiro=[]) => ({ customers:[], serviceOrders:[order], moduleRecords:{ Financeiro:financeiro, "Razão financeiro":[] } });
const order = (extra={}) => ({ id:"OS-1", client:"Cliente", status:"Em andamento", total:0, ...extra });
const step = (prev, next) => prepareOperationalState(prev, next, admin, now);

test("OS concluída sem valor e depois precificada atualiza o título e abre a fila fiscal", () => {
  const s0 = state(order());
  const s1 = step(s0, state(order({ status:"Concluída" })));
  const title1 = s1.moduleRecords.Financeiro.find(item => item.serviceOrderId === "OS-1");
  assert.equal(title1.value, 0);
  assert.equal((s1.moduleRecords["Central Fiscal"] || []).length, 0);
  const s2 = step(s1, { ...structuredClone(s1), serviceOrders:[order({ status:"Concluída", total:350 })] });
  const title2 = s2.moduleRecords.Financeiro.find(item => item.serviceOrderId === "OS-1");
  assert.equal(title2.value, 350);
  assert.equal(title2.valueSyncSource, "Total da OS");
  assert.equal(s2.moduleRecords["Central Fiscal"].filter(item => item.serviceOrderId === "OS-1").length, 1);
});

test("título com baixa não é alterado pelo total da OS", () => {
  const paid = { id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Recebida", value:200, settledValue:200, settlementHistory:[{ id:"S1", value:200 }] };
  const s0 = state(order({ status:"Concluída", total:200 }), [paid]);
  const s1 = step(s0, { ...structuredClone(s0), serviceOrders:[order({ status:"Concluída", total:500 })] });
  assert.equal(s1.moduleRecords.Financeiro[0].value, 200);
});

test("título cancelado não volta a receber valor", () => {
  const canceled = { id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Cancelada", value:0 };
  const s0 = state(order({ status:"Concluída", total:0 }), [canceled]);
  const s1 = step(s0, { ...structuredClone(s0), serviceOrders:[order({ status:"Concluída", total:500 })] });
  assert.equal(s1.moduleRecords.Financeiro[0].value, 0);
});
