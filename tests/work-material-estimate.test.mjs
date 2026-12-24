import test from "node:test";import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,compatibleMaterialCost,completionCostEstimate} from "../lib/work-material-estimate.ts";
const plan={...emptyWorkMaterialPlanning(),remainingFridgeHouses:2,remainingExhaustPipeHouses:2,remainingExhaustFinishHouses:1,copperKgPrice:100,copperThreeEighthKgPrice:120,copperQuarterKgPerMeter:.15,copperThreeEighthKgPerMeter:.2,insulationQuarterPriceMeter:1,insulationThreeEighthPriceMeter:2,ppPriceMeter:5,exhaustUnitPrice:50,exhaustFinishUnitPrice:10,exhaustPipePriceMeter:3,exhaustPipeMetersPerHouse:5,environments:[{id:"a",name:"Sala",copperMeters:10}],quantitiesConfirmed:true};
test("work estimate uses separate copper prices, units, exaustion quantities and confirms the composition",()=>{
 const r=estimateWorkMaterials(plan,10);
 assert.equal(r.complete,true);assert.equal(r.total,1040);assert.equal(r.qKg,3);assert.equal(r.eKg,4);assert.equal(r.ppTotal,22);assert.equal(r.pipeMeters,10);
 assert.equal(estimateWorkMaterials({...plan,quantitiesConfirmed:false},10).total,null);
 assert.equal(estimateWorkMaterials(emptyWorkMaterialPlanning(),10).total,null);
 assert.equal(estimateWorkMaterials({...plan,remainingFridgeHouses:11},10).errors.length>0,true);
});
test("zero price is unknown unless the material is explicitly provided by the customer",()=>{
 const missing=estimateWorkMaterials({...plan,ppPriceMeter:0},10);
 assert.equal(missing.total,null);assert.equal(missing.knownTotal,930);assert.match(missing.issues.join(" "),/Cabo PP/);
 const supplied=estimateWorkMaterials({...plan,ppPriceMeter:0,customerSuppliedMaterials:["pp"]},10);
 assert.equal(supplied.total,930);assert.equal(supplied.rows.find(r=>r.key==="pp").quantity,22);
});
test("material import uses only actual saved price with compatible unit and never assumes conversions",()=>{
 assert.equal(compatibleMaterialCost({cost:129,unitOfMeasure:"KG",status:"Ativo"},"copperQuarter"),129);
 assert.equal(compatibleMaterialCost({cost:129,unitOfMeasure:"M"},"copperQuarter"),null);
 assert.equal(compatibleMaterialCost({cost:7.5,unitOfMeasure:"M",status:"Inativo"},"pp"),null);
 assert.equal(compatibleMaterialCost({cost:0,unitOfMeasure:"UN"},"finish"),null);
 assert.equal(compatibleMaterialCost({cost:25,unitOfMeasure:"UN"},"finish"),25);
});
test("completion forecast requires known material, labor, logistics and other costs",()=>{
 assert.equal(completionCostEstimate(1040,500,120,0),1660);
 assert.equal(completionCostEstimate(1040,null,120,0),null);
 assert.equal(completionCostEstimate(null,500,120,0),null);
});
