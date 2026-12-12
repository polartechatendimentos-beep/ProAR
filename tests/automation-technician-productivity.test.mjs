import test from "node:test";
import assert from "node:assert/strict";
import {technicianProductivity} from "../lib/automation-technician-productivity.ts";
const staff=[{id:"A",name:"Técnico A"},{id:"B",name:"Técnico B"}];
const order={id:"O1",status:"Concluída",employeeId:"A",techId:"A",date:"2026-12-10",checkInAt:"2026-12-10T12:00:00Z",checkOutAt:"2026-12-10T14:00:00Z"};
const run=(rows,employees=staff,from="2026-12-10",to="2026-12-10")=>technicianProductivity(rows,employees,from,to,"2026-12-12T22:00:00Z");
test("conta conclusões únicas, mede intervalos e não duplica horas sobrepostas",()=>{
 const rows=[order,{...order,id:"O2",checkInAt:"2026-12-10T13:00:00Z",checkOutAt:"2026-12-10T15:00:00Z"},{...order,id:"O3",employeeId:"B",techId:"B"},{...order,id:"O4",status:"Cancelada"}];
 const before=structuredClone(rows),r=run(rows);
 assert.equal(r.completed,3);assert.equal(r.assignedCount,3);assert.equal(r.measured,3);assert.equal(r.elapsedMs,21600000);assert.equal(r.unionMs,18000000);assert.equal(r.overlapMs,3600000);assert.equal(r.overlapCount,1);assert.equal(r.complete,false);assert.equal(r.persisted,false);assert.deepEqual(rows,before);
});
test("data de conclusão usa São Paulo, não UTC ou data agendada",()=>{
 const a={...order,checkInAt:"2026-12-11T00:00:00Z",checkOutAt:"2026-12-11T02:00:00Z",date:"2026-12-11"};
 assert.equal(run([a]).completed,1);assert.equal(run([a],staff,"2026-12-11","2026-12-11").completed,0);
});
test("vínculos ambíguos, duplicidades e dados incompletos são separados",()=>{
 const rows=[order,{...order,id:"O2",techId:"B"},{...order,id:"O3",checkInAt:"2026-12-10T16:00:00Z"},{...order,id:"O4",checkOutAt:undefined},{...order,id:"O5",checkOutAt:"invalid",date:"invalid"},{...order,id:"O6"},{...order,id:"O6"}];
 const r=run(rows);assert.equal(r.completed,3);assert.equal(r.unassigned,1);assert.equal(r.invalidDuration,1);assert.equal(r.measured,1);assert.equal(r.missingCompletionScheduled,1);assert.equal(r.missingCompletionUnknown,1);assert.equal(r.duplicateRows,2);assert.equal(r.complete,false);
 assert.equal(run([order],[...staff,staff[0]]).unassigned,1);
 assert.throws(()=>run([order],staff,"2026-12-10","2026-12-13"));
});
test("intervalos adjacentes não são sobrepostos, timestamps inválidos não são inferidos",()=>{
 const r=run([order,{...order,id:"O2",checkInAt:"2026-12-10T14:00:00Z",checkOutAt:"2026-12-10T15:00:00Z"}]);
 assert.equal(r.unionMs,10800000);assert.equal(r.overlapCount,0);assert.equal(r.complete,true);
 assert.equal(run([{...order,checkInAt:"2026-02-30T14:00:00Z"}]).invalidDuration,1);
});
