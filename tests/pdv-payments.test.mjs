import test from "node:test";
import assert from "node:assert/strict";
import {summarizePdvPayments} from "../lib/pdv-payments.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {newPdvDraftId,pdvDraftCommand,PDV_REVIEW_STATUS} from "../lib/pdv-offline.ts";

const split=[{method:"PIX",amount:120.25},{method:"Cartão de crédito",amount:179.75}];
const actor={username:"caixa-teste",can:()=>true};
const now="2026-11-28T15:00:00Z";
const fixture=()=>({customers:[],serviceOrders:[],moduleRecords:{Produtos:[{id:"P-1",name:"Peça de teste",kind:"Produto",value:300,stockCurrent:4}]}});
const proposal=()=>pdvDraftCommand({id:newPdvDraftId(),proposal:{items:[{id:"P-1",quantity:1,unitPrice:300}],paymentMethod:"PIX",plannedPayments:split,discount:0}});
const restore=(state,cmd)=>applyOperationalCommand(state,cmd,actor,now);

test("Pix and card close exactly in cents; incomplete, duplicate, precision and excess fail",()=>{
  assert.equal(summarizePdvPayments(split,300).complete,true);
  assert.equal(summarizePdvPayments(split.slice(0,1),300).remaining,179.75);
  assert.equal(summarizePdvPayments([...split,split[0]],300).complete,false);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:300.001}],300).complete,false);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:301},{method:"Dinheiro",amount:10}],300).overpaid,true);
  const cash=summarizePdvPayments([{method:"PIX",amount:120},{method:"Dinheiro",amount:200}],300);
  assert.equal(cash.change,20);
  assert.deepEqual(cash.net,[{method:"PIX",amount:120},{method:"Dinheiro",amount:180}]);
});

test("offline split remains unverified; online confirmation records portions on one order and consumes stock once",()=>{
  const cmd=proposal();
  const {state:pending}=restore(fixture(),cmd);
  const before=pending.moduleRecords.Vendas[0];
  assert.equal(before.status,PDV_REVIEW_STATUS);
  assert.equal(before.pdvPayments,undefined);
  assert.deepEqual(before.pdvPaymentIntent,split.map(row=>({...row,status:"Não verificado"})));
  const incoming=structuredClone(pending);
  const order=incoming.moduleRecords.Vendas[0];
  order.pdvPayments=split;
  assert.throws(()=>prepareOperationalState(pending,incoming,actor,now),/aguarda conferência/);
  order.status="Pedido confirmado";
  order.pdvPayments=split.slice(0,1);
  assert.throws(()=>prepareOperationalState(pending,incoming,actor,now),/soma/);
  order.pdvPayments=split;
  const saved=prepareOperationalState(pending,incoming,actor,now);
  assert.deepEqual(saved.moduleRecords.Vendas[0].pdvPayments,split);
  assert.equal(saved.moduleRecords.Vendas.length,1);
  assert.equal(saved.moduleRecords.Produtos[0].stockCurrent,3);
  assert.equal((saved.moduleRecords.Financeiro??[]).length,0);
  assert.equal(restore(saved,cmd).replay,true);
  const changed={...cmd,data:{...cmd.data,plannedPayments:[{method:"PIX",amount:300}]}};
  assert.throws(()=>restore(saved,changed),/outra operação|dados diferentes/);
  assert.equal(restore(saved,cmd).state.moduleRecords.Produtos[0].stockCurrent,3);
});

test("recording a new online split retains historical sales without touching their data",()=>{
  const cmd=proposal();
  const old=fixture();
  old.moduleRecords.Vendas=[{id:"VEN-LEGADA",value:5,paymentMethod:"PIX",status:"Pedido confirmado"}];
  const incoming=structuredClone(old);
  incoming.moduleRecords.Vendas.push({id:cmd.recordId,status:"Pedido confirmado",value:300,paymentMethod:"PIX",pdvPayments:split,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}]});
  const saved=prepareOperationalState(old,incoming,actor,now);
  assert.deepEqual(saved.moduleRecords.Vendas[0],old.moduleRecords.Vendas[0]);
  assert.deepEqual(saved.moduleRecords.Vendas[1].pdvPayments,split);
  assert.equal(restore(saved,cmd).replay,true);
});

test("Only a cash surplus can appear beside the customer-facing total",async()=>{
  const {readFile}=await import("node:fs/promises");
  const app=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const css=await readFile(new URL("../app/pdv-polartech.css",import.meta.url),"utf8");
  assert.match(app,/pdv-customer-totals[\s\S]*TOTAL DA VENDA[\s\S]*pdv-customer-change[\s\S]*breakdown\.valid&&change>0[\s\S]*TROCO EM DINHEIRO/);
  assert.match(css,/pdv-customer-totals\[data-has-change="true"\]\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:320}],300).change,0);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:120},{method:"Dinheiro",amount:200}],300).change,20);
});

test("pending PDV does not silently discard conflicting or malformed intended payments",()=>{
  const cmd=proposal();
  for(const plannedPayments of [null,[null],[{method:"Vale inválido",amount:1}], [...split,split[0]],[{method:"PIX",amount:1.001}], [{method:"PIX",amount:301}]]) {
    assert.throws(()=>restore(fixture(),{...cmd,data:{...cmd.data,plannedPayments}}),error=>error.status===422&&error.code==="PDV_DRAFT_REVIEW");
  }
  const partial=[{method:"PIX",amount:100}];
  const pending=restore(fixture(),{...cmd,data:{...cmd.data,plannedPayments:partial}}).state;
  assert.deepEqual(pending.moduleRecords.Vendas[0].pdvPaymentIntent,[{...partial[0],status:"Não verificado"}]);
  assert.equal(pending.moduleRecords.Vendas[0].pdvPayments,undefined);
});

test("replay needs the original visible sale, not just the journal entry",()=>{
  const cmd=proposal(),pending=restore(fixture(),cmd).state;
  const removed=structuredClone(pending);
  removed.moduleRecords.Vendas=[];
  assert.throws(()=>restore(removed,cmd),error=>error.status===409&&error.code==="PDV_DRAFT_RECONCILE");
  assert.equal(removed.moduleRecords.Vendas.length,0);
  assert.equal(removed.moduleRecords.Produtos[0].stockCurrent,4);
  assert.equal(restore(pending,cmd).replay,true);
});

test("lost online receipt matches net split and cash change, without rebooking inventory or a payment",()=>{
  const cmd=proposal(), old=fixture();
  cmd.data.plannedPayments=[{method:"PIX",amount:120},{method:"Dinheiro",amount:200}];
  const input=structuredClone(old);
  input.moduleRecords.Vendas=[{id:cmd.recordId,status:"Pedido confirmado",category:"Venda PDV",value:300,paymentMethod:"PIX",pdvPayments:cmd.data.plannedPayments,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}]}];
  const saved=prepareOperationalState(old,input,actor,now);
  const recovered=restore(saved,cmd);
  assert.equal(recovered.replay,true);
  assert.deepEqual(recovered.state.moduleRecords.Vendas[0].pdvPayments,[{method:"PIX",amount:120},{method:"Dinheiro",amount:180}]);
  assert.equal(recovered.state.moduleRecords.Produtos[0].stockCurrent,3);
  assert.equal((recovered.state.moduleRecords.Financeiro??[]).length,0);
  const changed={...cmd,data:{...cmd.data,plannedPayments:[{method:"PIX",amount:130},{method:"Dinheiro",amount:190}]}};
  assert.throws(()=>restore(saved,changed),error=>error.status===409);
});
