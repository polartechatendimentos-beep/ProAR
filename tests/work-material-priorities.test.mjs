import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases,workPurchasePriorities,workPlanningBusinessDate} from "../lib/work-material-estimate.ts";
const today="2026-12-26";
const plan={...emptyWorkMaterialPlanning(),remainingFridgeHouses:1,remainingExhaustPipeHouses:2,remainingExhaustFinishHouses:2,copperKgPrice:129,copperQuarterKgPerMeter:.15,copperThreeEighthKgPerMeter:.203,insulationQuarterPriceMeter:1.7,insulationThreeEighthPriceMeter:1.8,ppPriceMeter:7.5,exhaustUnitPrice:89,exhaustFinishUnitPrice:25,exhaustPipePriceMeter:7,exhaustPipeMetersPerHouse:6,environments:[{id:"a",name:"Sala",copperMeters:10}],quantitiesConfirmed:true};
const calc=p=>estimateWorkMaterials(p,10);
const classify=p=>workPurchasePriorities(p,calc(p),today);
test("late incoming and uncovered quantities are independently flagged and sorted",()=>{
 const p={...plan,materialCoverage:{exhaustPipe:{reserved:5,incoming:4,purchaseRef:"OC-TESTE",expectedDate:"2026-12-24"}}};
 const result=classify(p),row=result.rows.find(r=>r.key==="exhaustPipe");
 assert.equal(result.rows[0].key,"exhaustPipe");assert.deepEqual(row.flags,["overdue","buy"]);assert.equal(row.days,-2);assert.equal(row.buy,3);assert.equal(row.purchaseCost,21);assert.equal(result.overdue,1);
 assert.equal(estimateWorkPurchases(p,calc(p)).total,result.rows.reduce((s,r)=>s+(r.purchaseCost??0),0).toFixed(2)*1);
});
test("today, next three days and later dates are distinguished",()=>{
 const p={...plan,materialCoverage:{pp:{reserved:0,incoming:11,purchaseRef:"A",expectedDate:today},exhaustPipe:{reserved:0,incoming:12,purchaseRef:"B",expectedDate:"2026-12-29"},finish:{reserved:0,incoming:2,purchaseRef:"C",expectedDate:"2026-12-30"}}};
 const r=classify(p);
 assert.equal(r.overdue,0);assert.equal(r.dueToday,1);assert.equal(r.upcoming,1);
 assert.deepEqual(r.rows.find(x=>x.key==="pp").flags,["today"]);
 assert.deepEqual(r.rows.find(x=>x.key==="exhaustPipe").flags,["upcoming"]);
 assert.deepEqual(r.rows.find(x=>x.key==="finish").flags,[]);
});
test("client-supplied and fully reserved items do not produce irrelevant overdue alerts",()=>{
 const p={...plan,customerSuppliedMaterials:["pp"],materialCoverage:{pp:{reserved:0,incoming:11,expectedDate:"2026-12-24"},exhaustPipe:{reserved:12,incoming:9,expectedDate:"2026-12-24"},finish:{reserved:2,incoming:0,expectedDate:"2026-12-24"}}};
 const r=classify(p);
 for(const key of ["pp","exhaustPipe","finish"])assert.deepEqual(r.rows.find(x=>x.key===key).flags,[]);
 assert.equal(r.overdue,0);
});
test("unknown purchase metadata and price are review flags, never invented dates",()=>{
 const p={...plan,ppPriceMeter:0,materialCoverage:{pp:{reserved:3,incoming:4}}};
 const r=classify(p),row=r.rows.find(x=>x.key==="pp");
 assert.deepEqual(row.flags,["buy","missingDate","missingReference","missingPrice"]);
 assert.equal(row.days,null);assert.equal(row.purchaseCost,null);assert.equal(r.provisional,true);assert.ok(r.review>=1);
});
test("invalid input suppresses priority classification; incomplete plan is provisional",()=>{
 const invalid={...plan,materialCoverage:{pp:{reserved:0,incoming:2,expectedDate:"2026-02-30"}}};
 assert.equal(classify(invalid).usable,false);assert.deepEqual(classify(invalid).rows,[]);
 assert.equal(classify({...plan,quantitiesConfirmed:false}).provisional,true);
});
test("business date follows Mirassol midnight rather than UTC",()=>{
 assert.equal(workPlanningBusinessDate(new Date("2026-12-26T02:59:59Z")),"2026-12-25");
 assert.equal(workPlanningBusinessDate(new Date("2026-12-26T03:00:00Z")),"2026-12-26");
});
