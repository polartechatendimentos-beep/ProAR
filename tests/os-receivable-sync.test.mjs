import test from "node:test";
import assert from "node:assert/strict";
import { prepareOperationalState } from "../lib/operational-ledger.ts";
const admin = { username:"audit.test", displayName:"Auditoria", can:()=>true };
const now = "2026-12-14T12:00:00Z";
const state = (order, financeiro=[]) => ({ customers:[], serviceOrders:[order], moduleRecords:{ Financeiro:financeiro, "Razão financeiro":[] } });
const order = (extra={}) => ({ id:"OS-1", client:"Cliente", status:"Em andamento", total:0, ...extra });
const step = (prev, next) => prepareOperationalState(prev, next, admin, now);

test("OS concluída sem valor não cria título; valor confirmado cria título e fila fiscal", () => {
  const s0 = state(order());
  const s1 = step(s0, state(order({ status:"Concluída" })));
  const title1 = s1.moduleRecords.Financeiro.find(item => item.serviceOrderId === "OS-1");
  assert.equal(title1, undefined);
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

test("OS concluída sem total não usa o preço do catálogo nem cria título ou fiscal", () => {
  const services = [{ id:"SER-1", name:"Carga de fluido", value:449.99 }, { id:"SER-2", name:"Higienização", value:180 }];
  const base = { customers:[], serviceOrders:[order({ catalogItems:[{ id:"SER-1", kind:"Serviço" }, { id:"SER-2", kind:"Serviço", quantity:2 }] })], moduleRecords:{ Financeiro:[], "Razão financeiro":[], "Serviços":services } };
  const next = structuredClone(base); next.serviceOrders[0].status = "Concluída";
  const s1 = step(base, next);
  const title = s1.moduleRecords.Financeiro.find(item => item.serviceOrderId === "OS-1");
  assert.equal(title, undefined);
  assert.equal((s1.moduleRecords["Central Fiscal"]||[]).length,0);
});

test("título histórico de R$ 0 permanece sem preenchimento automático pelo catálogo", () => {
  const services = [{ id:"SER-1", value:100 }];
  const zero = { id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Em aberto", value:0 };
  const s0 = { customers:[], serviceOrders:[order({ status:"Concluída", catalogItems:[{ id:"SER-1", kind:"Serviço" }] })], moduleRecords:{ Financeiro:[zero], "Razão financeiro":[], "Serviços":services } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.moduleRecords.Financeiro[0].value, 0);
  assert.equal((s1.moduleRecords["Central Fiscal"]||[]).length, 0);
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

test("item incluído pelo celular com preço zero não utiliza o preço do catálogo", () => {
  const services = [{ id:"SER-1", value:250 }];
  const s0 = { customers:[], serviceOrders:[order({ status:"Concluída", catalogItems:[{ id:"SER-1", kind:"Serviço", quantity:2, price:0 }] })], moduleRecords:{ Financeiro:[{ id:"FIN-OS-OS-1", serviceOrderId:"OS-1", transactionType:"Receber", status:"Em aberto", value:0 }], "Razão financeiro":[], "Serviços":services } };
  const s1 = step(s0, structuredClone(s0));
  assert.equal(s1.moduleRecords.Financeiro[0].value, 0);
});

test("fechamento de campo com valor acordado gera conta a receber, nunca pagamento",()=>{
 const s=state(order());const next=state(order({status:"Concluída",total:700,fieldBilling:{mode:"confirmed",amount:700,method:"Pix",recordedBy:"forjado"}}));
 const saved=step(s,next);const title=saved.moduleRecords.Financeiro[0];
 assert.equal(title.value,700);assert.equal(title.status,"Em aberto");assert.equal(title.paymentMethodExpected,"Pix");assert.equal(title.valueSyncSource,"Valor acordado na OS");assert.equal(saved.serviceOrders[0].fieldBilling.recordedBy,admin.username);
 assert.equal((saved.moduleRecords["Razão financeiro"]||[]).filter(item=>item.kind==="Baixa").length,0);
 assert.equal(saved.moduleRecords["Central Fiscal"].length,1);
 const retry=step(saved,structuredClone(saved));assert.equal(retry.moduleRecords.Financeiro.length,1);
});
test("valor pendente de revisão não gera títulos nem presume valor mesmo se OS tem preço",()=>{
 const s=state(order({total:700}));const next=state(order({status:"Concluída",total:700,fieldBilling:{mode:"review"}}));
 const saved=step(s,next);assert.equal(saved.moduleRecords.Financeiro.length,0);
 assert.equal((saved.moduleRecords["Central Fiscal"]||[]).length,0);
 const priced=structuredClone(saved);priced.serviceOrders[0].fieldBilling={mode:"confirmed",amount:700,method:"Cartão"};
 const released=step(saved,priced);assert.equal(released.moduleRecords.Financeiro[0].value,700);
});
test("OS de contrato não gera título ou fila fiscal direta",()=>{
 const s=state(order({certameId:"CT-1",total:700}));const next=state(order({status:"Concluída",certameId:"CT-1",total:700,fieldBilling:{mode:"not-applicable"}}));
 const saved=step(s,next);assert.equal(saved.moduleRecords.Financeiro.length,0);assert.equal((saved.moduleRecords["Central Fiscal"]||[]).length,0);
});
test("título histórico sem alteração não vira cobrança somente por abertura do app",()=>{
 const prev=state(order({status:"Concluída",total:700}));const saved=step(prev,structuredClone(prev));assert.equal(saved.moduleRecords.Financeiro.length,0);
});

test("mudança posterior de valor confirmado exige nova conferência",()=>{
 const s=state(order());const saved=step(s,state(order({status:"Concluída",total:700,fieldBilling:{mode:"confirmed",amount:700,method:"Pix"}})));
 const changed=structuredClone(saved);changed.serviceOrders[0].total=750;
 assert.throws(()=>step(saved,changed),e=>e.code==="OS_BILLING_REVIEW_REQUIRED");
});
