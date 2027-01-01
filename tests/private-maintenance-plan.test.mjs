import test from "node:test";
import assert from "node:assert/strict";
import {previewPrivateMaintenancePlan} from "../lib/private-maintenance-plan.ts";
const context=()=>({customers:[{id:"CLI-1",name:"CLIENTE TESTE"}],titles:[],orders:[],pmoc:[]});
const draft={contractId:"MAN-2027-001",customerId:"CLI-1",service:"Higienização",scope:"Dois splits, higienização conforme acordado.",equipmentCount:2,startDate:"2027-01-01",firstDue:"2027-01-31",firstVisit:"2027-01-31",monthlyCents:10000,renewalAdjustmentBp:null};
test("annual plan previews two visits and 12 monthly installments without any write",()=>{
 const c=context(),before=structuredClone(c),result=previewPrivateMaintenancePlan(draft,c);
 assert.equal(result.startDate,"2027-01-01");assert.equal(result.endDate,"2027-12-31");assert.equal(result.renewalDate,"2028-01-01");assert.equal(result.simulation,true);assert.equal(result.persisted,false);
 assert.deepEqual(result.visits.map(v=>v.plannedDate),["2027-01-31","2027-07-31"]);assert.equal(result.visits[0].weekend,true);assert.equal(result.visits[0].equipmentCount,2);
 assert.equal(result.billing.length,12);assert.equal(result.billing[1].dueDate,"2027-02-28");assert.equal(result.billing[2].dueDate,"2027-03-31");assert.equal(result.totalCents,120000);assert.equal(result.renewalMonthlyCents,null);assert.deepEqual(c,before);
});
test("leap day, month end and manual renewal percentage do not alter current obligations",()=>{
 const r=previewPrivateMaintenancePlan({...draft,startDate:"2028-01-01",firstDue:"2028-01-31",firstVisit:"2028-02-29",renewalAdjustmentBp:550},context());
 assert.equal(r.billing[1].dueDate,"2028-02-29");assert.equal(r.visits[1].plannedDate,"2028-08-29");assert.equal(r.renewalMonthlyCents,10550);assert.equal(r.totalCents,120000);
});
test("detect exact previous links even when canceled, distinct plans raise review",()=>{
 const c=context();c.titles=[{contractId:draft.contractId.toLowerCase(),status:"Cancelado"},{id:"FIN-CTR-"+draft.contractId+"-02"}];
 c.orders=[{privateMaintenancePlanId:draft.contractId}];c.pmoc=[{id:"OTHER",customerId:"CLI-1",status:"Ativo"},{id:"PMOC-2",contractId:draft.contractId,customerId:"CLI-1",status:"Cancelado"}];
 const result=previewPrivateMaintenancePlan(draft,c);assert.equal(result.conflicts,4);assert.equal(result.otherPlans,1);
});
test("reject invalid client, dates, incomplete term, quantity, price or scope",()=>{
 for(const patch of [{firstVisit:"2027-07-01"},{firstDue:"2027-02-01"},{startDate:"2027-02-30"},{firstVisit:"2026-12-31"},{monthlyCents:0},{monthlyCents:2.5},{monthlyCents:NaN},{equipmentCount:0},{equipmentCount:1.5},{renewalAdjustmentBp:-10},{scope:"x"},{service:"PMOC"},{customerId:"BAD"},{contractId:"x"}])assert.throws(()=>previewPrivateMaintenancePlan({...draft,...patch},context()));
 const c=context();c.customers.push(c.customers[0]);assert.throws(()=>previewPrivateMaintenancePlan(draft,c),/duplicidade/);
});
