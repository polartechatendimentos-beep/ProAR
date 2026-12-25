import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases} from "../lib/work-material-estimate.ts";
const initial={...emptyWorkMaterialPlanning(),remainingFridgeHouses:2,remainingExhaustPipeHouses:2,remainingExhaustFinishHouses:1,copperKgPrice:100,copperThreeEighthKgPrice:120,copperQuarterKgPerMeter:.15,copperThreeEighthKgPerMeter:.2,insulationQuarterPriceMeter:1,insulationThreeEighthPriceMeter:2,ppPriceMeter:5,exhaustUnitPrice:50,exhaustFinishUnitPrice:10,exhaustPipePriceMeter:3,exhaustPipeMetersPerHouse:5,environments:[{id:"a",name:"Sala",copperMeters:10}],quantitiesConfirmed:true};
const estimate=p=>estimateWorkMaterials(p,10);
const purchases=p=>estimateWorkPurchases(p,estimate(p));
test("purchase forecast deducts reserved stock and confirmed receipts without changing composition cost",()=>{
 const plan={...initial,materialCoverage:{pp:{reserved:10,incoming:4},copperQuarter:{reserved:1,incoming:.5}}};
 const result=purchases(plan);
 assert.equal(estimate(plan).total,1040);
 assert.deepEqual(result.rows.filter(r=>["pp","copperQuarter"].includes(r.key)).map(r=>[r.key,r.unit,r.required,r.reserved,r.incoming,r.buy,r.purchaseCost]),[
   ["copperQuarter","kg",3,1,.5,1.5,150],["pp","m",22,10,4,8,40]]);
 assert.equal(result.total,820);
});
test("excess coverage never generates negative purchases or credits",()=>{
 const result=purchases({...initial,materialCoverage:{exhaust:{reserved:7,incoming:10},pp:{reserved:0,incoming:50}}});
 assert.deepEqual(result.rows.filter(r=>["exhaust","pp"].includes(r.key)).map(r=>[r.reserved,r.incoming,r.buy,r.purchaseCost]),[[0,22,0,0],[1,0,0,0]]);
 assert.equal(result.total,880);
});
test("customer supplied materials are kept in composition but never included as purchases",()=>{
 const p={...initial,customerSuppliedMaterials:["pp"],ppPriceMeter:0,materialCoverage:{pp:{reserved:3,incoming:3}}};
 const r=purchases(p).rows.find(r=>r.key==="pp");
 assert.deepEqual([r.quantity,r.required,r.reserved,r.incoming,r.buy,r.purchaseCost],[22,0,0,0,0,0]);
 assert.equal(purchases(p).total,930);
});
test("unconfirmed quantities or missing costs never yield a confirmed purchase total",()=>{
 const draft={...initial,quantitiesConfirmed:false,ppPriceMeter:0};
 const result=purchases(draft);
 assert.equal(result.total,null);assert.equal(result.knownTotal,930);
 assert.equal(result.rows.find(r=>r.key==="pp").purchaseCost,null);
 assert.equal(purchases({...initial,quantitiesConfirmed:false}).total,null);
});
test("malformed coverage, invalid quantities and fractional units are rejected by existing save validation",()=>{
 for(const materialCoverage of [null,[],{foreign:{reserved:1,incoming:0}},{pp:null},{pp:{reserved:-1,incoming:0}},{pp:{reserved:0,incoming:Infinity}},{pp:{reserved:"5",incoming:0}},{finish:{reserved:.5,incoming:1}}]){
  const p={...initial,materialCoverage};
  assert.ok(estimate(p).errors.some(e=>/cobertura|estoque reservado/i.test(e)));
  assert.equal(purchases(p).total,null);
 }
 assert.equal(purchases(initial).total,1040);
});
