import test from "node:test";
import assert from "node:assert/strict";
import {serviceDurationEvidence} from "../lib/proar-service-duration-evidence.ts";
const now=new Date("2026-12-27T12:00:00Z"),base=Date.parse("2026-12-26T09:00:00-03:00");
const row=(id,min,extra={})=>({id,companyId:"T",status:"Concluída",catalogItems:[{id:"S",kind:"Serviço",quantity:1}],checkInAt:new Date(base).toISOString(),checkOutAt:new Date(base+min*60000).toISOString(),...extra});
test("exact service sample yields rounded p75 and median, never updates the service or exposes OS data",()=>{
 const orders=[40,60,65,70,95].map((n,i)=>row("O"+i,n)),copy=structuredClone(orders);
 const m=serviceDurationEvidence("T",["S","Z"],orders,now);
 assert.deepEqual(m.get("S"),{completed:5,measured:5,medianMinutes:65,planningMinutes:70,status:"review"});
 assert.deepEqual(m.get("Z"),{completed:0,measured:0,medianMinutes:null,planningMinutes:null,status:"insufficient"});
 assert.deepEqual(orders,copy);
});
test("exclude duplicate orders, ambiguous items, unlinked names, multiple units, and incomplete status",()=>{
 const orders=[row("dup",30),row("dup",31),row("multiple",30,{catalogItems:[{id:"S",kind:"Serviço",quantity:1},{id:"R",kind:"Serviço",quantity:1}]}),row("quantity",30,{catalogItems:[{id:"S",kind:"Serviço",quantity:2}]}),row("open",30,{status:"Não concluída"}),row("legacy",30,{catalogItems:undefined,service:"S"}),row("equipment",30,{equipmentIds:["E1","E2"]}),row("ok",60)];
 assert.deepEqual(serviceDurationEvidence("T",["S"],orders,now).get("S"),{completed:1,measured:1,medianMinutes:null,planningMinutes:null,status:"insufficient"});
});
test("coverage and recency are required; missing check-in cannot become a measurement",()=>{
 const good=[1,2,3,4,5].map(i=>row("o"+i,60));
 const missing=[1,2,3].map(i=>row("missing"+i,60,{checkInAt:undefined,completedAt:new Date(base+3600000).toISOString(),durationMinutes:60}));
 const old=row("old",60,{checkInAt:"2026-08-01T08:00:00-03:00",checkOutAt:"2026-08-01T09:00:00-03:00"});
 const future=row("future",60,{checkOutAt:"2026-12-28T09:00:00-03:00"});
 const e=serviceDurationEvidence("T",["S"],[...good,...missing,old,future],now).get("S");
 assert.equal(e.completed,8);assert.equal(e.measured,5);assert.equal(e.planningMinutes,null);
});
test("cross-tenant evidence is rejected and out-of-range durations are not silently clipped",()=>{
 assert.equal(serviceDurationEvidence("T",["S"],[row("other",60,{companyId:"Z"})],now).size,0);
 const e=serviceDurationEvidence("T",["S"],[490,500,520,540,550].map((n,i)=>row("O"+i,n)),now).get("S");
 assert.equal(e.planningMinutes,null);assert.equal(e.status,"outside_range");
});
