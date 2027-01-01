import test from "node:test";
import assert from "node:assert/strict";
import {PRIVATE_PLAN_REVIEW_MODULE,planGenerationPreview} from "../lib/private-maintenance-activation.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
const now="2027-01-01T16:00:00Z",actor={username:"gestor",can:()=>true};
const draft={contractId:"MAN-2027-001",customerId:"CLI-1",service:"Higienização",scope:"Dois splits, higienização conforme acordado.",equipmentCount:2,startDate:"2027-01-01",firstDue:"2027-01-31",firstVisit:"2027-01-31",monthlyCents:10000,renewalAdjustmentBp:null};
function base(){
 const initial={_companyId:"fixture",_revision:1,customers:[{id:"CLI-1",name:"CLIENTE TESTE"}],serviceOrders:[],moduleRecords:{Financeiro:[],"Razão financeiro":[],"Livro de estoque":[],Vendas:[],PMOC:[]}};
 const result=applyOperationalCommand(initial,{action:"private-plan-draft",idempotencyKey:"plan-draft-1",data:{companyId:"fixture",stateRevision:1,draft,reason:"Conferência do plano anual.",expectedPreviousId:null,confirmed:true}},actor,now).state;
 result._revision=2;return result;
}
const draftId="MAN-DRAFT-plan-draft-1";
const cmd=(s,extra={},id="plan-review-1")=>({action:"private-plan-review",idempotencyKey:id,data:{companyId:"fixture",stateRevision:s._revision,draftId,draftVersion:1,contractId:draft.contractId,customerId:draft.customerId,totalCents:120000,evidence:"Contrato assinado conferido",reference:"Contrato 2027-001",reason:"Aceite de cliente conferido.",confirmed:true,...extra}});
test("preview exact 12 titles and 2 visits with no appointments, status or cash writes",()=>{
 const state=base(),before=structuredClone(state),plan=planGenerationPreview(state,draftId,"2027-01-01");
 assert.equal(plan.generated,false);assert.equal(plan.totalCents,120000);assert.equal(plan.titleRows.length,12);
 assert.equal(plan.titleRows[11].reference,"FIN-CTR-MAN-2027-001-12");assert.equal(plan.titleRows[11].dueDate,"2027-12-31");
 assert.equal(plan.visitRows.length,2);assert.equal(plan.visitRows[1].targetDate,"2027-07-31");
 assert.ok(plan.visitRows.every(v=>v.technician===null&&v.time===null&&v.status==="A definir"));assert.deepEqual(state,before);
});
test("manager approval binds exact draft and evidence, only audit and review appended; repeat is idempotent",()=>{
 const s=base(),next=applyOperationalCommand(s,cmd(s),actor,now).state,review=next.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE][0];
 assert.equal(review.status,"Conferido para geração");assert.equal(review.draftId,draftId);assert.equal(review.reviewedBy,"gestor");assert.equal(review.snapshot.generated,false);assert.equal(review.snapshot.titleRows.length,12);assert.equal(review.snapshot.visitRows.length,2);
 for(const k of Object.keys(s.moduleRecords).filter(k=>k!=="Auditoria operacional"))assert.deepEqual(next.moduleRecords[k],s.moduleRecords[k]);assert.deepEqual(next.serviceOrders,s.serviceOrders);
 assert.equal(applyOperationalCommand(next,cmd(s),actor,now).replay,true);
 assert.throws(()=>applyOperationalCommand(next,cmd(next,{},"plan-review-2"),actor,now),/já foi conferida/);
});
test("stale revisions, old draft, conflict, overdue and missing evidence fail closed",()=>{
 const s=base();for(const patch of [{companyId:"other"},{stateRevision:0},{draftVersion:2},{customerId:"bad"},{totalCents:1},{evidence:"fake"},{reference:""},{confirmed:false}])assert.throws(()=>applyOperationalCommand(s,cmd(s,patch),actor,now));
 assert.throws(()=>applyOperationalCommand(s,cmd(s),{username:"vendedor",can:p=>p==="comercial.editar"},now),/não autorizada/);
 assert.throws(()=>applyOperationalCommand(s,cmd(s),actor,"2027-02-01T12:00:00Z"),/anteriores/);
 const conflict=structuredClone(s);conflict.moduleRecords.Financeiro.push({id:"FIN-CTR-MAN-2027-001-01",status:"Cancelado"});assert.throws(()=>applyOperationalCommand(conflict,cmd(conflict),actor,now),/vinculados/);
 const revised=applyOperationalCommand(s,{action:"private-plan-draft",idempotencyKey:"plan-draft-2",data:{companyId:"fixture",stateRevision:2,draft:{...draft,monthlyCents:11000},reason:"Valor revisado pelo gestor.",expectedPreviousId:draftId,confirmed:true}},actor,now).state;
 assert.throws(()=>applyOperationalCommand(revised,cmd(revised),actor,now),/substituído/);
 const pmoc=structuredClone(s);pmoc.moduleRecords.PMOC.push({id:"PMOC-OUTRO",customerId:"CLI-1",status:"Ativo"});assert.throws(()=>applyOperationalCommand(pmoc,cmd(pmoc),actor,now),/PMOC/);assert.equal(applyOperationalCommand(pmoc,cmd(pmoc,{pmocReviewed:true}),actor,now).state.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE].length,1);
});
test("approval is confidential, cannot be changed or injected through generic saves",()=>{
 const s=base(),next=applyOperationalCommand(s,cmd(s),actor,now).state;
 const admin={username:"gestor",role:"Administrador",permissions:["*"]},staff={username:"financeiro",role:"Financeiro",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(next,staff,()=>true).moduleRecords[PRIVATE_PLAN_REVIEW_MODULE],undefined);
 assert.equal(projectOperationalState(next,admin,()=>true).moduleRecords[PRIVATE_PLAN_REVIEW_MODULE].length,1);
 const fake=structuredClone(next);fake.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE][0].status="Ativo";assert.throws(()=>prepareOperationalState(next,fake,actor,now),/exclusivamente/);
 assert.deepEqual(mergeOperationalView(next,fake,admin,()=>true).moduleRecords[PRIVATE_PLAN_REVIEW_MODULE],next.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE]);
 const omitted=structuredClone(next);delete omitted.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE];assert.deepEqual(prepareOperationalState(next,omitted,actor,now).moduleRecords[PRIVATE_PLAN_REVIEW_MODULE],next.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE]);
});
