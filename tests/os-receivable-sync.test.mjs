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

test("OS concluída pelo celular sem total usa o preço do catálogo e marca para conferência", () => {
  const services = [{ id:"SER-1", name:"Carga de fluido", value:449.99 }, { id:"SER-2", name:"Higienização", value:180 }];
  const base = { customers:[], serviceOrders:[order({ catalogItems:[{ id:"SER-1", kind:"Serviço" }, { id:"SER-2", kind:"Serviço", quantity:2 }] })], moduleRecords:{ Financeiro:[], "Razão financeiro":[], "Serviços":services } };
  const next = structuredClone(base); next.serviceOrders[0].status = "Concluída";
  const s1 = step(base, next);
  const title = s1.moduleRecords.Financeiro.find(item => item.serviceOrderId === "OS-1");
  assert.equal(title.value, 809.99);
  assert.equal(title.valueSyncSource, "Catálogo — conferir");
  const fiscal = s1.moduleRecords["Central Fiscal"].find(item => item.serviceOrderId === "OS-1");
  assert.equal(fiscal.value, 809.99);
  assert.equal(fiscal.valueSource, "Catálogo — conferir");
});

test("título de R$ 0 já existente é preenchido pelo catálogo na próxima gravação", () => {
  const services = [{ id:"SER-1", value:100 }];
  const zero = { id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Em aberto", value:0 };
  const s0 = { customers:[], serviceOrders:[order({ status:"Concluída", catalogItems:[{ id:"SER-1", kind:"Serviço" }] })], moduleRecords:{ Financeiro:[zero], "Razão financeiro":[], "Serviços":services } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.moduleRecords.Financeiro[0].value, 100);
  assert.equal(s1.moduleRecords["Central Fiscal"].length, 1);
});

test("item sem preço no catálogo não gera estimativa", () => {
  const s0 = { customers:[], serviceOrders:[order({ status:"Concluída", catalogItems:[{ id:"X", kind:"Serviço" }] })], moduleRecords:{ Financeiro:[{ id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Em aberto", value:0 }], "Razão financeiro":[], "Serviços":[] } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.moduleRecords.Financeiro[0].value, 0);
});

test("OS sem vínculo ganha o cliente quando o nome é único; homônimos ficam sem vínculo", () => {
  const customers = [{ id:"C1", name:"PREFEITURA MUNICIPAL DE BALSAMO" }, { id:"C2", name:"Tiago Viana" }, { id:"C3", name:"TIAGO VIANA" }];
  const s0 = { customers, serviceOrders:[ order({ id:"OS-A", client:"Prefeitura Municipal de Bálsamo" }), order({ id:"OS-B", client:"Tiago Viana" }) ], moduleRecords:{ Financeiro:[], "Razão financeiro":[] } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.serviceOrders.find(o => o.id === "OS-A").customerId, "C1");
  assert.equal(s1.serviceOrders.find(o => o.id === "OS-B").customerId, undefined);
});

test("item incluído pelo celular com preço 0 usa o preço do catálogo quando a OS não tem total", () => {
  const services = [{ id:"SER-1", value:250 }];
  const s0 = { customers:[], serviceOrders:[order({ status:"Concluída", catalogItems:[{ id:"SER-1", kind:"Serviço", quantity:2, price:0 }] })], moduleRecords:{ Financeiro:[{ id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Em aberto", value:0 }], "Razão financeiro":[], "Serviços":services } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.moduleRecords.Financeiro[0].value, 500);
});
