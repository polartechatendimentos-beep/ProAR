import test from "node:test";
import assert from "node:assert/strict";
import {overheadAllocation} from "../lib/automation-overhead-allocation.ts";
test("rateio preserva centavos, com desempate estável e sem mutação",()=>{
 const items=[{reference:"OS1",weight:1},{reference:"OS2",weight:1},{reference:"OS3",weight:1}],before=structuredClone(items);
 const r=overheadAllocation(100,items);assert.deepEqual(r.rows.map(x=>x.allocatedCents),[3334,3333,3333]);assert.equal(r.totalCents,10000);assert.equal(r.persisted,false);assert.deepEqual(items,before);
 const tiny=overheadAllocation(.01,items);assert.deepEqual(tiny.rows.map(x=>x.allocatedCents),[1,0,0]);
});
test("proporções fracionárias e valores grandes conservam o total",()=>{
 const r=overheadAllocation(1000000000,[{reference:"A",weight:1000000},{reference:"B",weight:.125},{reference:"C",weight:250000}]);
 assert.equal(r.rows.reduce((n,x)=>n+x.allocatedCents,0),100000000000);assert.ok(r.rows[0].allocatedCents>r.rows[2].allocatedCents);
});
test("rejeita pesos inválidos, duplicidades e valores sem centavos exatos",()=>{
 for(const rows of [[],[{reference:"A",weight:0}],[{reference:"A",weight:1.0001}],[{reference:"A",weight:1},{reference:" a ",weight:2}],[{reference:"",weight:1}]])assert.throws(()=>overheadAllocation(10,rows));
 assert.throws(()=>overheadAllocation(1.001,[{reference:"A",weight:1}]));
});
