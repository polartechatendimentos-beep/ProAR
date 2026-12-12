import test from "node:test";
import assert from "node:assert/strict";
import {customerCreditReview} from "../lib/automation-credit-review.ts";
const today="2026-12-11",customers=[{id:"C1",creditLimit:1000,balancePosted:150,financialStatus:"Liberado"},{id:"C2",creditLimit:2000}];
const t={id:"F1",customerId:"C1",transactionType:"Receber",status:"Recebida parcialmente",value:500,settledValue:100,dueDate:"2026-12-10"};
test("exposição por vínculo explícito, sem somar saldo cadastral potencialmente sobreposto",()=>{
 const rows=[t,{...t,id:"F2",customerId:"C2"},{...t,id:"F3",transactionType:"Pagar"},{...t,id:"F4",status:"Cancelada"},{...t,id:"F5",status:"Recebida",settledValue:500}];
 const before=structuredClone(rows),r=customerCreditReview(customers,rows,today,"C1",20000);
 assert.equal(r.limitCents,100000);assert.equal(r.postedCents,15000);assert.equal(r.openCents,40000);assert.equal(r.overdueCents,40000);assert.equal(r.projectedCents,60000);assert.equal(r.scenarioAvailableCents,40000);assert.equal(r.authorized,false);assert.equal(r.persisted,false);assert.equal(r.status,"review");assert.deepEqual(rows,before);
});
test("inconsistências, vínculo ausente e duplicidade não autorizam crédito",()=>{
 const r=customerCreditReview(customers,[t,t,{...t,id:"N",customerId:undefined},{...t,id:"X",settledValue:600},{...t,id:"Y",dueDate:"2026-02-30"}],today,"C1",0);
 assert.equal(r.excluded,3);assert.equal(r.unlinked,1);assert.equal(r.undatedCount,1);assert.equal(r.openCents,40000);assert.equal(r.status,"review");
 assert.throws(()=>customerCreditReview([...customers,customers[0]],[],today,"C1",0));
 assert.throws(()=>customerCreditReview(customers,[],today,"C3",0));
});
test("limite ultrapassado, bloqueio cadastral e limite ausente são distintos",()=>{
 assert.equal(customerCreditReview(customers,[t],today,"C1",70000).status,"over_limit");
 assert.equal(customerCreditReview([{...customers[0],financialStatus:"Bloqueado"}],[t],today,"C1",0).status,"blocked");
 assert.equal(customerCreditReview([{id:"C1"}],[t],today,"C1",0).status,"no_limit");
 assert.throws(()=>customerCreditReview(customers,[t],today,"C1",-1));
});
