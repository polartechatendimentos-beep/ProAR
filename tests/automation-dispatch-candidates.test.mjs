import test from "node:test";
import assert from "node:assert/strict";
import {dispatchCandidates} from "../lib/automation-dispatch-candidates.ts";
const target={id:"O",status:"Agendada",date:"2026-12-14",time:"10:00",estimatedDurationMinutes:60,serviceType:"Higienização"};
const employee={id:"A",name:"Técnico A",status:"Ativo",serviceCompetencies:["Higienização"],workdayStart:"08:00",workdayEnd:"17:00"};
test("candidatos respeitam competência, jornada e sobreposição de horários",()=>{
 const staff=[employee,{...employee,id:"B",name:"Técnico B"},{...employee,id:"C",serviceCompetencies:["Atendimento técnico"]},{...employee,id:"D",workdayEnd:"10:30"},{...employee,id:"E",status:"Inativo"},{...employee,id:"F",workdayStart:""}];
 const orders=[target,{...target,id:"P",employeeId:"B",time:"09:30",estimatedDurationMinutes:45},{...target,id:"Q",employeeId:"A",time:"09:00"}];
 const before=structuredClone({staff,orders}),r=dispatchCandidates(orders,staff,"O","2026-12-13");
 assert.equal(r.candidateCount,1);assert.equal(r.rows[0].id,"A");assert.equal(r.rows.find(x=>x.id==="B").overlaps,1);assert.ok(r.rows.find(x=>x.id==="C").reasons.includes("skill"));assert.ok(r.rows.find(x=>x.id==="D").reasons.includes("outside_workday"));assert.ok(r.rows.find(x=>x.id==="E").reasons.includes("inactive"));assert.ok(r.rows.find(x=>x.id==="F").reasons.includes("workday_unknown"));assert.equal(r.availabilityConfirmed,false);assert.equal(r.persisted,false);assert.deepEqual({staff,orders},before);
});
test("agenda incerta bloqueia candidato identificado, sem inventar horário",()=>{
 const r=dispatchCandidates([target,{...target,id:"P",employeeId:"A",time:""},{...target,id:"Q",date:"2026-12-12",status:"Em andamento",employeeId:"B"},{...target,id:"R",employeeId:""}],[employee,{...employee,id:"B"}],"O","2026-12-13");
 assert.equal(r.candidateCount,0);assert.equal(r.unresolvedOrders,1);assert.ok(r.rows.every(x=>x.reasons.includes("schedule_review")));
});
test("rejeita referência duplicada, data passada, serviço e duração não confirmados",()=>{
 for(const patch of [{serviceType:"Outro"},{time:"invalid"},{estimatedDurationMinutes:0},{date:"2026-12-12"},{status:"Concluída"}])assert.throws(()=>dispatchCandidates([{...target,...patch}],[employee],"O","2026-12-13"));
 assert.throws(()=>dispatchCandidates([target,target],[employee],"O","2026-12-13"));
 assert.equal(dispatchCandidates([target],[employee,employee],"O","2026-12-13").excludedEmployees,2);
});
