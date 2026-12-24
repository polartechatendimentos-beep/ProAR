import test from "node:test";import assert from "node:assert/strict";import {technicalSheetCost,workforceCostLine,travelCostLines,replaceCostGroup,quoteMarginWarnings} from "../lib/catalog-operational-costs.ts";import {orderCostEvidence} from "../lib/order-cost-evidence.ts";
test("technical sheet uses registered costs and blocks missing or self-referential material",()=>{
 const products=[{id:"c",name:"Cobre",kind:"Produto",cost:10}];const result=technicalSheetCost([{productId:"c",quantityPerUnit:2}],products);assert.equal(result.complete,true);assert.equal(result.lines[0].quantity*result.lines[0].unitCost,20);
 assert.equal(technicalSheetCost([{productId:"c",quantityPerUnit:1}],products,"c").complete,false);
 assert.equal(technicalSheetCost([{productId:"missing",quantityPerUnit:1}],products).complete,false);
});
test("hourly team and round-trip travel costs are usable without duplicating generated lines",()=>{
 const labor=workforceCostLine({monthlySalary:2000,monthlyBurden:500,benefits:500,productiveHours:100,people:2},2);assert.equal(labor.quantity*labor.unitCost,120);
 const travel=travelCostLines({kilometers:100,kmPerLiter:10,fuelPerLiter:6,vehiclePerKm:0.2,tolls:15});assert.equal(travel.reduce((s,l)=>s+l.quantity*l.unitCost,0),95);
 assert.equal(replaceCostGroup(travel,travel,"generated:travel:").length,3);
});
test("allocated discount alerts known loss or below-target prices without counting unknown as profitable",()=>{
 const result=quoteMarginWarnings([{id:"a",quantity:1,unitPrice:200},{id:"b",quantity:1,unitPrice:100}],[{id:"a",cost:160},{id:"b",cost:80,costTaxPercent:0,costMarginPercent:10,costCardFeePercent:0,costExpensePercent:0}],60);
 assert.equal(result.belowCost+result.belowTarget,1);
});
test("OS cost evidence values recorded withdrawals once and reports missing or reversed costs",()=>{
 const order={id:"OS1",total:200,materialCost:20,laborCost:30,travelCost:5,otherCosts:0,commission:0,checkInAt:"2026-12-01T10:00:00Z",checkOutAt:"2026-12-01T12:00:00Z",catalogItems:[{id:"P",kind:"Produto",quantity:2}]};
 const ledger=[{id:"CONSUMPTION-1",serviceOrderId:"OS1",quantity:-2,unitCostReferenceCents:1000},{id:"CONSUMPTION-2",serviceOrderId:"OS2",quantity:-10,unitCostReferenceCents:1000}];
 const valid=orderCostEvidence(order,[{id:"P",kind:"Produto",cost:12}],ledger);assert.equal(valid.materials,20);assert.equal(valid.identified,55);assert.equal(valid.result,145);assert.equal(valid.plannedReference,24);assert.equal(valid.elapsedHours,2);
 assert.equal(orderCostEvidence({...order,laborCost:undefined},[],ledger).result,null);
 const partial=orderCostEvidence({...order,materialCost:undefined},[],[...ledger,{id:"CONSUMPTION-3",serviceOrderId:"OS1",quantity:1}]);assert.equal(partial.reversal,true);assert.equal(partial.result,null);
});
