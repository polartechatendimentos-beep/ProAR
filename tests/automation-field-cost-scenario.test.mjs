import test from "node:test";
import assert from "node:assert/strict";
import {laborEvidence,fieldCostScenario} from "../lib/automation-field-cost-scenario.ts";
const now="2026-12-11T23:00:00.000Z",order={id:"OS1",employeeId:"E1",techId:"E1",status:"Concluída",checkInAt:"2026-12-11T12:00:00Z",checkOutAt:"2026-12-11T14:30:00.000Z"},employees=[{id:"E1",name:"QA"}];
test("duração registrada e técnico explícito, sem mutação",()=>{
 const orders=[order],before=structuredClone(orders),r=laborEvidence(orders,employees,"OS1",now);
 assert.equal(r.elapsedMs,9000000);assert.equal(r.complete,true);assert.equal(r.employeeId,"E1");assert.equal(r.persisted,false);assert.deepEqual(orders,before);
});
test("vínculos conflitantes, duplicados, cancelamento e datas inválidas bloqueiam cenário",()=>{
 for(const patch of [{techId:"E2"},{employeeId:"X",techId:"X"},{status:"Cancelada"},{checkOutAt:"2026-12-12T14:30:00Z"},{checkInAt:"2026-02-30T12:00:00Z"},{checkInAt:"2026-12-09T12:00:00Z"},{checkOutAt:undefined}]){
  assert.equal(laborEvidence([{...order,...patch}],employees,"OS1",now).complete,false);
 }
 assert.equal(laborEvidence([order],[...employees,employees[0]],"OS1",now).complete,false);
 assert.throws(()=>laborEvidence([order,order],employees,"OS1",now));
});
const base={elapsedMs:9000000,people:2,hourlyRate:50,extraExpense:20,travel:{mode:"per_km",km:30,rate:1.5}};
test("cenário separa mão de obra, tarifa por km e combustível",()=>{
 const r=fieldCostScenario(base);assert.equal(r.laborCents,25000);assert.equal(r.travelCents,4500);assert.equal(r.totalCents,31500);assert.equal(r.persisted,false);
 const fuel=fieldCostScenario({...base,travel:{mode:"fuel_only",km:30,kmPerLiter:10,pricePerLiter:6}});
 assert.equal(fuel.travelCents,1800);assert.equal(fuel.totalCents,28800);
 assert.equal(fieldCostScenario({...base,travel:{mode:"none"}}).totalCents,27000);
});
test("rejeita parâmetros inválidos e arredondamento indevido",()=>{
 for(const patch of [{people:0},{people:1.5},{hourlyRate:0},{hourlyRate:1.001},{elapsedMs:0},{elapsedMs:90000000},{extraExpense:-1},{travel:{mode:"per_km",km:-1,rate:1}},{travel:{mode:"fuel_only",km:30,kmPerLiter:0,pricePerLiter:6}}])assert.throws(()=>fieldCostScenario({...base,...patch}));
});
