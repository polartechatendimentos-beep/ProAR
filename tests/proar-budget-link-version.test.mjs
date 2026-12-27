import test from "node:test";
import assert from "node:assert/strict";
import {budgetVersion,budgetLinkPayload,currentPublicBudget,checkBudgetSnapshot,decideBudget} from "../lib/budget-link.ts";
const customer={id:"c1",name:"Cliente",status:"Ativo"};
const budget={id:"ORC-1",client:"Cliente",customerId:"c1",structureId:"u1",status:"Enviado",value:100,discount:0,surcharge:0,paymentMethod:"PIX",budgetPriceTable:"Padrão",endDate:"2027-01-05",purchaseItems:[{productId:"p1",kind:"Serviço",description:"Revisão",quantity:1,unitValue:100,discountPercent:0}]};
const company={id:"tenant-a",name:"Empresa A",cnpj:"00.000.000/0000-00"};
const today="2026-12-26",now=today+"T12:00:00Z";
test("the published proposal is one exact active customer and an eligible saved budget",()=>{
 assert.equal(currentPublicBudget([budget],[customer],budget.id,today),budget);
 for(const rows of [[],[budget,budget],[{...budget,customerId:"other"}],[{...budget,endDate:"2026-12-25"}],[{...budget,status:"Cancelado"}],[{...budget,approvalRequired:true,approvalStatus:"Pendente"}]])assert.throws(()=>currentPublicBudget(rows,[customer],budget.id,today));
 assert.throws(()=>currentPublicBudget([budget],[customer,customer],budget.id,today));
 assert.throws(()=>currentPublicBudget([{...budget,value:101}],[customer],budget.id,today));
 assert.throws(()=>currentPublicBudget([{...budget,endDate:"2027-02-30"}],[customer],budget.id,today));
});
test("approval version binds price, identity, item discount, payment and validity",()=>{
 const p=budgetLinkPayload(budget,company,"fixture-token");
 assert.equal(p.version,budgetVersion(budget));assert.equal(p.revision,1);
 assert.equal(checkBudgetSnapshot(p,budget,p.version),p.version);
 for(const patch of [{paymentMethod:"Boleto"},{customerId:"c2"},{structureId:"u2"},{surcharge:1},{discount:1},{endDate:"2027-01-06"},{notes:"condições diferentes"},{purchaseItems:[{...budget.purchaseItems[0],discountPercent:10}]}]){
  assert.throws(()=>checkBudgetSnapshot(p,{...budget,...patch},p.version));
 }
 assert.throws(()=>checkBudgetSnapshot(p,budget,"old-version"));
 const accepted=decideBudget(p,{decision:"Aprovado",name:"Cliente Teste"},today,now);
 assert.equal(accepted.revision,2);assert.equal(accepted.decision.version,p.version);
 assert.throws(()=>decideBudget(accepted,{decision:"Recusado",name:"Cliente Teste"},today,now));
 const updated=budgetLinkPayload({...budget,paymentMethod:"Boleto"},company,"new-token",accepted);
 assert.notEqual(updated.version,accepted.version);assert.equal(updated.decision,undefined);assert.equal(updated.revision,3);
});
test("printable proposal reconciles total without exposing private cost lines",()=>{
 const p=budgetLinkPayload({...budget,purchaseItems:[...budget.purchaseItems,{description:"Custo de deslocamento",kind:"Custo adicional",quantity:1,unitValue:20}],value:125,surcharge:5},company,"fixture-token");
 assert.equal(p.items.length,1);assert.doesNotMatch(JSON.stringify(p),/Custo de deslocamento/);assert.equal(p.otherCharges,20);assert.equal(p.total,125);assert.equal(p.surcharge,5);assert.equal(p.paymentMethod,"PIX");assert.equal(p.companyCnpj,company.cnpj);
});
