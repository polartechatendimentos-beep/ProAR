import test from "node:test";
import assert from "node:assert/strict";
import {contractCostEvidence} from "../lib/project-cost-control.ts";
const now=Date.parse("2027-01-02T12:00:00Z");
const os={id:"OS1",certameId:"C1",status:"Concluída",total:200,materialCost:20,laborCost:60,travelCost:10,otherCosts:0,commission:0,checkInAt:"2027-01-01T13:00:00Z",checkOutAt:"2027-01-01T15:00:00Z"};
const run=(orders)=>contractCostEvidence("C1",orders,[],[],[],now);
test("contract execution evidence pairs only the valid recorded visit and recorded labor cost",()=>{
 const r=run([os,{...os,id:"OS2",laborCost:0,checkOutAt:"2027-01-01T14:00:00Z"},{...os,id:"OS3",checkOutAt:undefined},{...os,id:"OS4",laborCost:undefined},{...os,id:"OS5",certameId:"C2"},{...os,id:"OS6",status:"Cancelada"}]);
 assert.equal(r.count,4);assert.equal(r.measured,3);assert.equal(r.recordedMinutes,300);assert.equal(r.paired,2);assert.equal(r.pairedLabor,60);assert.equal(r.laborPerVisitHour,20);
 assert.equal(r.knownCost,210);assert.equal(r.costComplete,false);
});
test("ambiguous OS IDs, including across contracts, are not counted twice or treated as complete",()=>{
 const r=run([os,{...os},{...os,id:"OS2"},{...os,id:"OS2",certameId:"C2"},{...os,id:undefined},{...os,id:"OS3"}]);
 assert.equal(r.ambiguous,4);assert.equal(r.count,1);assert.equal(r.knownCost,90);assert.equal(r.costComplete,false);assert.equal(r.revenueComplete,false);assert.equal(r.recordedMinutes,120);
});
test("invalid times, future times and absent costs never become zero arrivals or inferred labor",()=>{
 const r=run([{...os,checkOutAt:"2027-01-03T12:00:00Z"},{...os,id:"OS2",checkInAt:"2027-01-01T13:00:00"},{...os,id:"OS3",checkInAt:os.checkOutAt},{...os,id:"OS4",checkOutAt:undefined}]);
 assert.equal(r.measured,0);assert.equal(r.recordedMinutes,null);assert.equal(r.pairedLabor,null);assert.equal(r.laborPerVisitHour,null);
});
