import test from "node:test";
import assert from "node:assert/strict";
import {previewBtgSandboxSettlement,previewBtgSettlementBatch} from "../lib/automation-btg-settlement-preview.ts";
const company="qa-company",now="2026-12-10T13:00:00Z",actor={username:"qa",can:()=>true};
const base=()=>({_companyId:company,customers:[],serviceOrders:[],moduleRecords:{Financeiro:[{id:"F1",name:"QA título",value:100,settledValue:0,status:"Em aberto",transactionType:"Receber"}],"Contas financeiras":[{id:"BANK",name:"QA Banco",status:"Ativo",type:"Banco",openingBalance:0}]}});
const receipt={id:"44800000-0000-4000-8000-000000000030",titleId:"F1",amountCents:10000,status:"paid",endToEnd:"QA-END-TO-END",bankCompany:"30306294000145",environment:"sandbox"};
test("simula baixa e conciliação sem alterar estado ou retornar snapshot",()=>{
 const state=base(),before=structuredClone(state);
 const result=previewBtgSandboxSettlement(state,company,receipt,"BANK",actor,now);
 assert.equal(result.simulation,true);assert.equal(result.persisted,false);assert.equal(result.balanceAfterCents,0);assert.equal(result.reconciliationValidated,true);
 assert.deepEqual(state,before);assert.equal(Object.hasOwn(result,"state"),false);
 assert.deepEqual(previewBtgSandboxSettlement(state,company,receipt,"BANK",actor,now),result);
});
test("simulação de valor residual usa o saldo e não o total original",()=>{
 const state=base();state.moduleRecords.Financeiro[0].settledValue=25;state.moduleRecords.Financeiro[0].status="Recebida parcialmente";
 const before=structuredClone(state),result=previewBtgSandboxSettlement(state,company,{...receipt,amountCents:7500},"BANK",actor,now);
 assert.equal(result.balanceBeforeCents,7500);assert.equal(result.balanceAfterCents,0);assert.deepEqual(state,before);
});
test("bloqueia valor, estado, conta, escopo e permissões divergentes",()=>{
 const run=(state=base(),r=receipt,co=company,account="BANK",a=actor)=>previewBtgSandboxSettlement(state,co,r,account,a,now);
 assert.throws(()=>run(base(),{...receipt,status:"active"}));
 assert.throws(()=>run(base(),{...receipt,environment:"production"}));
 assert.throws(()=>run(base(),{...receipt,amountCents:9999}));
 assert.throws(()=>run(base(),receipt,"other"));
 assert.throws(()=>run(base(),receipt,company,"MISSING"));
 assert.throws(()=>run(base(),receipt,company,"BANK",{username:"qa",can:()=>false}),e=>e.status===403);
 const state=base();state.moduleRecords.Financeiro[0].transactionType="Pagar";assert.throws(()=>run(state));
 const inactive=base();inactive.moduleRecords["Contas financeiras"][0].status="Inativo";assert.throws(()=>run(inactive));
 const cancelled=base();cancelled.moduleRecords.Financeiro[0].status="Cancelada";assert.throws(()=>run(cancelled));
 const duplicate=base();duplicate.moduleRecords.Financeiro.push({...duplicate.moduleRecords.Financeiro[0]});assert.throws(()=>run(duplicate));
 const reconciled=base();reconciled.moduleRecords["Conciliações"]=[{reference:receipt.endToEnd}];assert.throws(()=>run(reconciled),/já identificada/);
});

test("rejeita referências Pix já utilizadas mesmo com espaços ou caixa divergente",()=>{
 for(const reference of ["  qa-end-to-end  ","  simulacao-btg-qa-end-to-end  "]){
  const state=base();state.moduleRecords["Conciliações"]=[{reference}];
  const before=structuredClone(state);
  assert.throws(()=>previewBtgSandboxSettlement(state,company,receipt,"BANK",actor,now),/já identificada/);
  assert.deepEqual(state,before);
 }
});
test("rejeita identificador malformado e saldos inconsistentes antes da simulação",()=>{
 assert.throws(()=>previewBtgSandboxSettlement(base(),company,{...receipt,id:"-".repeat(36)},"BANK",actor,now),/Confirmação simulada indisponível/);
 for(const [value,settledValue,amountCents] of [[90,-10,10000],[0,-100,10000],[100.001,0,10000],[100,100,10000],[100,101,10000]]){
  const state=base();Object.assign(state.moduleRecords.Financeiro[0],{value,settledValue});const before=structuredClone(state);
  assert.throws(()=>previewBtgSandboxSettlement(state,company,{...receipt,amountCents},"BANK",actor,now),/saldo atual diverge/);
  assert.deepEqual(state,before);
 }
});

test("lote de conferência avalia independentemente e preserva snapshot",()=>{
 const state=base();state.moduleRecords.Financeiro.push({id:"F2",name:"QA título 2",value:50,settledValue:0,status:"Em aberto",transactionType:"Receber"});
 const second={...receipt,id:"44800000-0000-4000-8000-000000000031",titleId:"F2",amountCents:5000,endToEnd:"QA-SECOND-END"};
 const before=structuredClone(state);
 const result=previewBtgSettlementBatch(state,company,[receipt,second],"BANK",actor,now);
 assert.equal(result.validated,2);assert.equal(result.review,0);assert.equal(result.persisted,false);assert.equal(result.independent,true);
 assert.deepEqual(state,before);assert.equal(Object.hasOwn(result,"state"),false);
 const mixed=previewBtgSettlementBatch(state,company,[receipt,{...second,amountCents:4999}],"BANK",actor,now);
 assert.equal(mixed.validated,1);assert.equal(mixed.review,1);assert.equal(mixed.results[1].status,"review");assert.deepEqual(state,before);
});
test("lote rejeita cobrança, título, EndToEnd repetidos, escopo e limite",()=>{
 const state=base(),second={...receipt,id:"44800000-0000-4000-8000-000000000031",titleId:"F2",endToEnd:"QA-SECOND-END"};
 const run=(receipts,co=company,a=actor)=>previewBtgSettlementBatch(state,co,receipts,"BANK",a,now);
 assert.throws(()=>run([receipt,receipt]),/repetida/);
 assert.throws(()=>run([receipt,{...second,titleId:"F1"}]),/repetida/);
 assert.throws(()=>run([receipt,{...second,endToEnd:receipt.endToEnd.toLowerCase()}]),/repetida/);
 assert.throws(()=>run([]),/inválida/);assert.throws(()=>run(Array(6).fill(receipt)),/inválida/);
 assert.throws(()=>run([receipt],"other"),/inválida/);
 assert.throws(()=>run([receipt],company,{username:"qa",can:()=>false}),e=>e.status===403);
});
