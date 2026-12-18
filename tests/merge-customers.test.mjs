import test from "node:test";
import assert from "node:assert/strict";
import { applyOperationalCommand } from "../lib/operational-ledger.ts";
const admin = { username:"adm", displayName:"Adm", can:()=>true };
const viewer = { username:"v", can:p=>p==="clientes.visualizar" };
const state = () => ({
  customers:[{ id:"C1", name:"TIAGO VIANA", status:"Ativo", phone:"" }, { id:"C2", name:"TIAGO VIANA", status:"Ativo", phone:"17999990000", city:"Mirassol" }],
  serviceOrders:[{ id:"OS-1", client:"TIAGO VIANA", customerId:"C1", status:"Agendada" }, { id:"OS-2", client:"TIAGO VIANA", status:"Concluída" }],
  moduleRecords:{ Financeiro:[{ id:"F1", customerId:"C1", client:"TIAGO VIANA", transactionType:"Receber", status:"Em aberto", value:10 }], "Razão financeiro":[] },
});
const cmd = (source, target) => ({ action:"merge-customers", recordId:source, data:{ targetId:target }, idempotencyKey:crypto.randomUUID() });

test("unir clientes move OS e títulos e inativa o duplicado sem apagar", () => {
  const next = applyOperationalCommand(state(), cmd("C1","C2"), admin, "2026-12-15T12:00:00Z").state;
  assert.deepEqual(next.serviceOrders.map(o => o.customerId), ["C2","C2"]);
  assert.equal(next.moduleRecords.Financeiro[0].customerId, "C2");
  const source = next.customers.find(c => c.id === "C1");
  assert.equal(source.status, "Inativo");
  assert.equal(source.mergedInto, "C2");
  assert.equal(next.customers.length, 2);
});

test("cadastro mantido herda telefone que faltava", () => {
  const next = applyOperationalCommand(state(), cmd("C2","C1"), admin, "2026-12-15T12:00:00Z").state;
  assert.equal(next.customers.find(c => c.id === "C1").phone, "17999990000");
});

test("exige permissão e cadastros válidos", () => {
  assert.throws(() => applyOperationalCommand(state(), cmd("C1","C2"), viewer), error => error.status === 403);
  assert.throws(() => applyOperationalCommand(state(), cmd("C1","C1"), admin), /diferentes/);
  assert.throws(() => applyOperationalCommand(state(), cmd("C1","X"), admin), /dois cadastros/);
});
