import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {PDV_CASH_TITLE_PREFIX} from "../lib/pdv-payments.ts";

const actor={username:"caixa-teste",can:()=>true};
const now="2026-12-17T15:00:00Z";
const base=()=>({customers:[],serviceOrders:[],moduleRecords:{Produtos:[{id:"P-1",name:"Peça de teste",kind:"Produto",value:300,stockCurrent:4}]}});
const sale=(payments,extra={})=>({id:"VEN-CASH-1",category:"Venda PDV",status:"Pedido confirmado",client:"Consumidor final",value:300,paymentMethod:payments[0].method,pdvPayments:payments,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}],...extra});
const confirm=(payments)=>{const old=prepareOperationalState(null,base(),actor,now);const next=structuredClone(old);(next.moduleRecords.Vendas??=[]).push(sale(payments));return {old,saved:prepareOperationalState(old,next,actor,now)};};
const cashTitle=state=>(state.moduleRecords.Financeiro??[]).find(row=>row.id===`${PDV_CASH_TITLE_PREFIX}VEN-CASH-1`);

test("cash sale with change books the net value into the Caixa account",()=>{
  const {saved}=confirm([{method:"Dinheiro",amount:320}]);
  const title=cashTitle(saved);
  assert.deepEqual([title.value,title.settledValue,title.status,title.saleId,title.transactionType],[300,300,"Recebida","VEN-CASH-1","Receber"]);
  const moves=saved.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id);
  assert.deepEqual(moves.map(row=>[row.accountId,row.signedValue]),[["CASH",300]]);
});

test("each payment method lands in its own account and boleto stays open",()=>{
  const {saved}=confirm([{method:"PIX",amount:100},{method:"Cartão de débito",amount:50},{method:"Boleto",amount:150}]);
  const title=cashTitle(saved);
  assert.deepEqual([title.value,title.settledValue,title.status],[300,150,"Recebida parcialmente"]);
  const moves=saved.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id).map(row=>[row.accountId,row.signedValue]).sort();
  assert.deepEqual(moves,[["CARD",50],["DIGITAL",100]]);
});

test("saving again does not book twice, and the title cannot be edited or deleted by hand",()=>{
  const {saved}=confirm([{method:"PIX",amount:300}]);
  const again=prepareOperationalState(saved,structuredClone(saved),actor,now);
  assert.equal(again.moduleRecords.Financeiro.filter(row=>row.saleId==="VEN-CASH-1").length,1);
  assert.equal(again.moduleRecords["Razão financeiro"].filter(row=>row.kind==="Baixa").length,1);
  const forged=structuredClone(saved);cashTitle(forged).value=250;
  assert.throws(()=>prepareOperationalState(saved,forged,actor,now),/gerado pelo PDV/);
  const removed=structuredClone(saved);removed.moduleRecords.Financeiro=[];
  assert.throws(()=>prepareOperationalState(saved,removed,actor,now),/Não exclua Financeiro/);
  const changed=structuredClone(saved);changed.moduleRecords.Vendas[0].pdvPayments=[{method:"Dinheiro",amount:300}];
  assert.throws(()=>prepareOperationalState(saved,changed,actor,now),/não pode mudar valor ou pagamento/);
});

test("canceling the sale reverses the payment; canceling the title alone is refused",()=>{
  const {saved}=confirm([{method:"PIX",amount:300}]);
  const direct=structuredClone(saved);Object.assign(cashTitle(direct),{status:"Cancelado",changeReason:"Lançado em duplicidade."});
  assert.throws(()=>prepareOperationalState(saved,direct,actor,now),/Cancele a venda no PDV/);
  const incoming=structuredClone(saved);
  Object.assign(incoming.moduleRecords.Vendas[0],{status:"Cancelado",changeReason:"Cliente desistiu."});
  const canceled=prepareOperationalState(saved,incoming,actor,now);
  const title=cashTitle(canceled);
  assert.equal(title.status,"Cancelado");
  assert.equal(title.settledValue,0);
  assert.equal(canceled.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id).reduce((sum,row)=>sum+row.signedValue,0),0);
  assert.equal(canceled.moduleRecords.Produtos[0].stockCurrent,4);
});

test("sales confirmed before this change are not booked retroactively",()=>{
  const old=prepareOperationalState(null,base(),actor,now);
  old.moduleRecords.Vendas=[sale([{method:"PIX",amount:300}])];
  const after=prepareOperationalState(old,structuredClone(old),actor,now);
  assert.equal((after.moduleRecords.Financeiro??[]).length,0);
});

const legacyState=(extra={})=>{
  const old=prepareOperationalState(null,base(),actor,now);
  const legacy=sale([{method:"Dinheiro",amount:300}],{date:"2026-08-13",...extra});
  delete legacy.pdvPayments;
  old.moduleRecords.Vendas=[legacy];
  return old;
};

test("recording the missing payment of an old sale books it once, dated on the sale day",()=>{
  const old=legacyState();
  const next=structuredClone(old);
  next.moduleRecords.Vendas[0].pdvPayments=[{method:"Dinheiro",amount:300}];
  const saved=prepareOperationalState(old,next,actor,now);
  const title=cashTitle(saved);
  assert.deepEqual([title.value,title.settledValue,title.status,title.competenceDate],[300,300,"Recebida","2026-08-13"]);
  assert.deepEqual(saved.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id).map(row=>[row.accountId,row.signedValue]),[["CASH",300]]);
  const again=prepareOperationalState(saved,structuredClone(saved),actor,now);
  assert.equal(again.moduleRecords.Financeiro.filter(row=>row.saleId==="VEN-CASH-1").length,1);
});

test("an old sale that already has a finance title is not booked again",()=>{
  const old=legacyState();
  old.moduleRecords.Financeiro=[{id:"FIN-MANUAL-1",name:"Venda VEN-CASH-1",saleId:"VEN-CASH-1",transactionType:"Receber",status:"Em aberto",value:300,date:"2026-08-13",dueDate:"2026-08-13",competenceDate:"2026-08-13"}];
  const next=structuredClone(old);
  next.moduleRecords.Vendas[0].pdvPayments=[{method:"Dinheiro",amount:300}];
  const saved=prepareOperationalState(old,next,actor,now);
  assert.equal(cashTitle(saved),undefined);
});
