import test from "node:test";
import assert from "node:assert/strict";
import {workforceReview,routeSequence,expiryState} from "../lib/automation-workforce-planning.ts";
const today="2026-12-13",day="2026-12-14",e={id:"E",name:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00",serviceCompetencies:["Higienização"],employeeDocuments:[{id:"D",name:"NR",kind:"NR",expiresAt:"2026-12-20"}]};
const o={id:"O",status:"Agendada",date:day,time:"09:00",estimatedDurationMinutes:60,employeeId:"E",address:"Rua das Flores, 100, Mirassol/SP"};
test("competências, vencimentos e capacidade calculada sem duplicar sobreposição",()=>{
 const orders=[o,{...o,id:"P",time:"09:30"},{...o,id:"Q",time:"16:30"},{...o,id:"U",employeeId:"X"}];
 const result=workforceReview([e],orders,day,today),r=result.rows[0];
 assert.equal(r.capacityMinutes,540);assert.equal(r.occupiedMinutes,120);assert.equal(r.unallocatedMinutes,420);assert.equal(r.overlaps,1);assert.equal(r.outside,1);assert.equal(r.certificatesReview,1);assert.equal(result.unknownAssignments,1);assert.equal(result.availabilityConfirmed,false);
 assert.equal(expiryState({status:"Vencido",expiresAt:"2027-12-01"},today,"2027-01-12"),"expired");
});
test("jornada inválida, OS sem duração e duplicidades não viram disponibilidade",()=>{
 const r=workforceReview([{...e,workdayEnd:""}],[{...o,estimatedDurationMinutes:0}],day,today);
 assert.equal(r.rows[0].capacityMinutes,null);assert.equal(r.rows[0].uncertain,1);assert.equal(r.rows[0].review,true);
 assert.equal(workforceReview([e,e],[o],day,today).excludedEmployees,2);
 assert.throws(()=>workforceReview([e],[o],"2026-12-12",today));
});
test("sequência ordena horários cadastrados e explicita limitações",()=>{
 const r=routeSequence([e],[{...o,id:"B",time:"11:00",address:""},o,{...o,id:"C",time:""}],"E",day);
 assert.deepEqual(r.rows.map(x=>x.id),["O","B","C"]);assert.equal(r.missingAddress,1);assert.equal(r.unknownTime,1);assert.equal(r.routeOptimized,false);assert.equal(r.persisted,false);
});
