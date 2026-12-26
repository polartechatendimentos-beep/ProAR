import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases,transferIncomingToReserved} from "../lib/work-material-estimate.ts";
import {materialPlanningHistory} from "../lib/work-material-history.ts";
const at="2026-12-26T11:00:00.000Z";
const initial={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true,materialCoverage:{exhaustPipe:{reserved:5,incoming:4,reservationRef:"RES-TESTE",purchaseRef:"OC-TESTE",expectedDate:"2027-01-05"}}};
test("reference fields and valid expected dates do not change the cost or coverage",()=>{
 const plain={...initial,materialCoverage:{exhaustPipe:{reserved:5,incoming:4}}};
 assert.equal(estimateWorkMaterials(initial,10).errors.length,0);
 assert.deepEqual(estimateWorkPurchases(initial,estimateWorkMaterials(initial,10)),estimateWorkPurchases(plain,estimateWorkMaterials(plain,10)));
 const next=transferIncomingToReserved(initial,"exhaustPipe",2);
 assert.deepEqual(next.materialCoverage.exhaustPipe,{...initial.materialCoverage.exhaustPipe,reserved:7,incoming:2});
});
test("invalid references and dates fail planning validation",()=>{
 for(const patch of [{purchaseRef:"a".repeat(101)},{reservationRef:"x\ny"},{purchaseRef:42},{expectedDate:"2027-02-30"},{expectedDate:"05/01/2027"},{expectedDate:42}]){
  const p={...initial,materialCoverage:{exhaustPipe:{...initial.materialCoverage.exhaustPipe,...patch}}};
  assert.ok(estimateWorkMaterials(p,10).errors.some(x=>x.includes("referências")));
 }
});
test("history identifies cost/coverage/source changes with authenticated metadata",()=>{
 const next={...initial,exhaustPipePriceMeter:8,materialCoverage:{exhaustPipe:{...initial.materialCoverage.exhaustPipe,purchaseRef:"OC-TESTE-2",expectedDate:"2027-01-08"}}};
 const entry=materialPlanningHistory(initial,next,"operador",15,at);
 assert.equal(entry.author,"operador");assert.equal(entry.revision,15);assert.equal(entry.at,at);
 assert.deepEqual(entry.changes.map(c=>[c.label,c.before,c.after]),[
 ["Tubulação exaustão (R$/m)","7","8"],
 ["Tubulação exaustão (m) · referência do pedido","OC-TESTE","OC-TESTE-2"],
 ["Tubulação exaustão (m) · previsão de chegada","2027-01-05","2027-01-08"]
 ]);
 assert.equal(materialPlanningHistory(initial,structuredClone(initial),"operador",16,at),null);
});
test("reference metadata remains consultative even if not supplied by the client",()=>{
 const next={...initial,customerSuppliedMaterials:["exhaustPipe"]};
 const row=estimateWorkPurchases(next,estimateWorkMaterials(next,10)).rows.find(r=>r.key==="exhaustPipe");
 assert.equal(row.buy,0);assert.equal(row.purchaseCost,0);
});
