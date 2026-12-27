import test from "node:test";
import assert from "node:assert/strict";
import {autonomousRegionalSlots} from "../lib/proar-autonomous-regional-slots.ts";
const now=new Date("2026-12-26T21:00:00Z"),date="2026-12-28",type="Higienização",company="tenant-test";
const customer={id:"c1",address:"Rua A 123",city:"Mirassol",state:"SP",status:"Ativo"};
const near={id:"c2",address:"Rua B 1",city:"Mirassol",state:"SP",status:"Ativo"},far={id:"c3",address:"Rua C 2",city:"São José do Rio Preto",state:"SP",status:"Ativo"};
const staff=[{id:"a",name:"A FICTÍCIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00",serviceCompetencies:[type]},{id:"z",name:"Z FICTÍCIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00",serviceCompetencies:[type]}];
const order=(id,tech,person,change={})=>({id,companyId:company,customerId:person.id,address:person.address,tech:tech.name,techId:tech.id,date,time:"08:00",status:"Agendada",estimatedDurationMinutes:60,...change});
const state=(orders=[])=>({customers:[customer,near,far],serviceOrders:orders,moduleRecords:{"Funcionários":staff}});
const slots=(s,time="09:30")=>autonomousRegionalSlots(s,company,customer,customer.address,staff,type,date,time,now,60);
test("prefer verified same-city adjacency among equally timed qualified technicians",()=>{
 const f=state([order("1",staff[0],far),order("2",staff[1],near)]);
 const before=structuredClone(f),result=slots(f);
 assert.deepEqual(result.map(s=>[s.employeeId,s.sameArea]),[["z",1],["a",0]]);
 assert.deepEqual(f,before);
});
test("do not offer a zero-gap change between different confirmed cities",()=>{
 const f=state([order("1",staff[0],far),order("2",staff[1],near)]);
 assert.deepEqual(slots(f,"09:00").map(s=>s.employeeId),["z"]);
});
test("unknown or different registered address provides no artificial city match",()=>{
 const f=state([order("1",staff[0],far),order("2",staff[1],near,{address:"Outra unidade"})]);
 const result=slots(f);assert.equal(result.find(s=>s.employeeId==="z").sameArea,0);
 assert.equal(result.find(s=>s.employeeId==="a").sameArea,0);
});
test("custom ambiguous closed labels and missing schedule evidence do not free a technician",()=>{
 const f=state([order("1",staff[0],near,{status:"Não concluída",time:"09:30"}),order("2",staff[1],near,{estimatedDurationMinutes:undefined})]);
 assert.deepEqual(slots(f),[]);
});
