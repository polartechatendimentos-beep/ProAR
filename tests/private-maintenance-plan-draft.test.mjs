import test from "node:test";
import assert from "node:assert/strict";
import {PRIVATE_PLAN_MODULE,privatePlanHistory} from "../lib/private-maintenance-plan-draft.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
const now="2027-01-01T16:00:00Z",actor={username:"gestor",can:()=>true};
const draft={contractId:"MAN-2027-001",customerId:"CLI-1",service:"Higienização",scope:"Dois splits, higienização conforme acordado.",equipmentCount:2,startDate:"2027-01-01",firstDue:"2027-01-31",firstVisit:"2027-01-31",monthlyCents:10000,renewalAdjustmentBp:null};
const base=()=>({_companyId:"fixture",_revision:1,customers:[{id:"CLI-1",name:"CLIENTE TESTE"},{id:"CLI-2",name:"OUTRO CLIENTE"}],serviceOrders:[],moduleRecords:{Financeiro:[],"Razão financeiro":[],"Livro de estoque":[],Vendas:[],PMOC:[]}});
const cmd=(s,extra={},operation="plan-draft-1")=>({action:"private-plan-draft",idempotencyKey:operation,data:{companyId:"fixture",stateRevision:s._revision,draft,reason:"Conferência do plano anual.",expectedPreviousId:null,confirmed:true,...extra}});
test("private plan draft writes only immutable draft and audit, replay no duplicate",()=>{
 const old=base(),next=applyOperationalCommand(old,cmd(old),actor,now).state,row=next.moduleRecords[PRIVATE_PLAN_MODULE][0];
 assert.equal(row.status,"Rascunho");assert.equal(row.customerId,draft.customerId);assert.equal(row.preview.billing.length,12);assert.equal(row.preview.visits.length,2);assert.equal(row.version,1);assert.equal(row.recordedBy,"gestor");assert.equal(next.moduleRecords["Auditoria operacional"].length,1);
 for(const k of Object.keys(old.moduleRecords))assert.deepEqual(next.moduleRecords[k],old.moduleRecords[k]);assert.deepEqual(next.serviceOrders,old.serviceOrders);
 assert.equal(applyOperationalCommand(next,cmd(old),actor,now).replay,true);
 assert.throws(()=>applyOperationalCommand(next,cmd(old,{reason:"Outro motivo diferente."}),actor,now),/já usado/);
});
test("revisions are protected by state CAS, prior record, customer and canonical ID",()=>{
 const old=base(),next=applyOperationalCommand(old,cmd(old),actor,now).state,prior=next.moduleRecords[PRIVATE_PLAN_MODULE][0];next._revision=2;
 const revised=applyOperationalCommand(next,cmd(next,{draft:{...draft,contractId:draft.contractId.toLowerCase(),monthlyCents:12000},expectedPreviousId:prior.id},"plan-draft-2"),actor,now).state;
 const rows=privatePlanHistory(revised.moduleRecords[PRIVATE_PLAN_MODULE],draft.contractId);assert.equal(rows.length,2);assert.equal(rows[1].version,2);assert.equal(rows[1].supersedes,prior.id);assert.equal(rows[0].draft.monthlyCents,10000);
 for(const patch of [{stateRevision:1},{expectedPreviousId:null},{draft:{...draft,customerId:"CLI-2"}},{draft}])assert.throws(()=>applyOperationalCommand(next,cmd(next,{expectedPreviousId:prior.id,...patch},"plan-draft-3"),actor,now));
});
test("reject wrong tenant, unconfirmed, unauthorized and linked identifiers, including canceled",()=>{
 const old=base();for(const patch of [{companyId:"other"},{confirmed:false},{reason:"x"},{draft:{...draft,monthlyCents:NaN}}])assert.throws(()=>applyOperationalCommand(old,cmd(old,patch),actor,now));
 assert.throws(()=>applyOperationalCommand(old,cmd(old),{username:"vendedor",can:p=>p==="comercial.editar"},now),/não autorizada/);
 old.moduleRecords.Financeiro.push({id:"FIN-CTR-"+draft.contractId+"-01",status:"Cancelado"});assert.throws(()=>applyOperationalCommand(old,cmd(old),actor,now),/já possui vínculos/);
 const pmoc=base();pmoc.moduleRecords.PMOC.push({id:"PMOC-OUTRO",customerId:"CLI-1",status:"Ativo"});
 assert.throws(()=>applyOperationalCommand(pmoc,cmd(pmoc),actor,now),/PMOC/);assert.equal(applyOperationalCommand(pmoc,cmd(pmoc,{pmocReviewed:true}),actor,now).state.moduleRecords[PRIVATE_PLAN_MODULE].length,1);
});
test("generic state cannot forge or remove plan; recurring generator cannot use reserved ID",()=>{
 const old=base(),next=applyOperationalCommand(old,cmd(old),actor,now).state;
 const admin={username:"gestor",role:"Administrador",permissions:["*"]},staff={username:"financeiro",role:"Financeiro",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(next,staff,()=>true).moduleRecords[PRIVATE_PLAN_MODULE],undefined);
 assert.equal(projectOperationalState(next,admin,()=>true).moduleRecords[PRIVATE_PLAN_MODULE].length,1);
 const fake=structuredClone(next);fake.moduleRecords[PRIVATE_PLAN_MODULE][0].draft.monthlyCents=1;
 assert.throws(()=>prepareOperationalState(next,fake,actor,now),/exclusivamente/);
 assert.deepEqual(mergeOperationalView(next,fake,admin,()=>true).moduleRecords[PRIVATE_PLAN_MODULE],next.moduleRecords[PRIVATE_PLAN_MODULE]);
 const omitted=structuredClone(next);delete omitted.moduleRecords[PRIVATE_PLAN_MODULE];assert.deepEqual(prepareOperationalState(next,omitted,actor,now).moduleRecords[PRIVATE_PLAN_MODULE],next.moduleRecords[PRIVATE_PLAN_MODULE]);
 assert.throws(()=>applyOperationalCommand(next,{action:"recurring",recordId:draft.contractId.toLowerCase(),idempotencyKey:"recurring-plan-1",data:{customerId:"CLI-1",reference:"Teste",firstDue:draft.firstDue,endDate:"2027-12-31",amountCents:10000,intervalMonths:1,count:12}},actor,now),/reservado/);
 const linked=structuredClone(next);linked.moduleRecords.Financeiro.push({id:"FIN-CTR-"+draft.contractId+"-01",name:"Teste",value:100,transactionType:"Receber",status:"Em aberto",contractId:draft.contractId});assert.throws(()=>prepareOperationalState(next,linked,actor,now),/reservado/);
});
