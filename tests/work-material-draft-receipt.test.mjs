import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases,transferIncomingToReserved} from "../lib/work-material-estimate.ts";
import {hasMaterialConflict,reconcileMaterialEditor,rebaseMaterialEditor} from "../lib/work-material-draft.ts";
const base={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true,materialCoverage:{exhaustPipe:{reserved:5,incoming:4}}};
const purchase=p=>estimateWorkPurchases(p,estimateWorkMaterials(p,10)).rows.find(r=>r.key==="exhaustPipe");
test("12 needed, 5 reserved and 4 incoming: receiving 2 does not count the same material twice",()=>{
 const before=purchase(base),next=transferIncomingToReserved(base,"exhaustPipe",2);
 assert.ok(next);assert.deepEqual(next.materialCoverage.exhaustPipe,{reserved:7,incoming:2});assert.equal(before.buy,3);assert.equal(purchase(next).buy,3);assert.equal(purchase(next).purchaseCost,21);
 assert.equal(estimateWorkMaterials(base,10).total,estimateWorkMaterials(next,10).total);
 assert.deepEqual(base.materialCoverage.exhaustPipe,{reserved:5,incoming:4});
});
test("receipt transfer rejects excess, invalid, client supplied and fractional unit entries",()=>{
 for(const quantity of [0,-1,NaN,Infinity,4.1,"2"])assert.equal(transferIncomingToReserved(base,"exhaustPipe",quantity),null);
 assert.equal(transferIncomingToReserved({...base,customerSuppliedMaterials:["exhaustPipe"]},"exhaustPipe",1),null);
 assert.equal(transferIncomingToReserved({...base,materialCoverage:{exhaust:{reserved:2,incoming:3}}},"exhaust",.5),null);
 assert.equal(transferIncomingToReserved(base,"pp",1),null);
});
test("pristine editor follows new server data; unsaved plan remains intact on a conflicting refresh",()=>{
 const server={...base,exhaustPipePriceMeter:8},draft={...base,exhaustPipePriceMeter:9};
 assert.deepEqual(reconcileMaterialEditor({base,draft:base},server),{base:server,draft:server});
 const pending={base,draft};
 assert.equal(reconcileMaterialEditor(pending,server),pending);
 assert.equal(hasMaterialConflict(pending,server),true);
 assert.equal(hasMaterialConflict(pending,base),false);
 assert.deepEqual(reconcileMaterialEditor(pending,draft),{base:draft,draft});
});
test("rebase keeps independent server edits and identifies overwritten fields",()=>{
 const draft={...base,exhaustPipePriceMeter:9},server={...base,remainingExhaustPipeHouses:3,exhaustPipePriceMeter:8};
 const result=rebaseMaterialEditor({base,draft},server);
 assert.deepEqual(result.conflicts,["exhaustPipePriceMeter"]);
 assert.equal(result.editor.draft.remainingExhaustPipeHouses,3);
 assert.equal(result.editor.draft.exhaustPipePriceMeter,9);
 assert.equal(result.editor.draft.quantitiesConfirmed,false);
 assert.equal(hasMaterialConflict(result.editor,server),false);
});
test("coverage changes are treated as a single conflict rather than combining incompatible balances",()=>{
 const draft=transferIncomingToReserved(base,"exhaustPipe",2);
 const server={...base,materialCoverage:{exhaustPipe:{reserved:5,incoming:7}}};
 const result=rebaseMaterialEditor({base,draft},server);
 assert.deepEqual(result.conflicts,["materialCoverage"]);
 assert.deepEqual(result.editor.draft.materialCoverage,draft.materialCoverage);
});
