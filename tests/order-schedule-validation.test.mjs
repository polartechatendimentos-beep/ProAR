import assert from "node:assert/strict";
import test from "node:test";

test("conferência sugere próximo intervalo sem reserva, seguindo nomes e vínculos",async()=>{
 const {exploreOrderSchedule}=await import("../lib/order-schedule-validation.ts");
 const date="2026-12-04", staff=[{id:"TEC-1",name:"João Silva"}], input={date,time:"09:00",tech:"Joao Silva",durationMinutes:60,creationRequestId:"retry"};
 const make=(id,time,extras={})=>({id,date,time,status:"Agendada",estimatedDurationMinutes:60,employeeId:"TEC-1",...extras});
 const rows=[make("OS1","09:00"),make("OS2","10:15",{estimatedDurationMinutes:45}),make("OS3","11:00",{status:"Rascunho"}),make("OS4","11:00",{employeeId:"TEC-2"}),make("OS5","11:00",{creationRequestId:"retry"})];
 const result=exploreOrderSchedule(rows,staff,input);
 assert.deepEqual(result.overlaps.map(x=>x.id),["OS1"]);
 assert.equal(result.nextTime,"11:00");
 assert.equal(exploreOrderSchedule([make("OS6","17:00",{estimatedDurationMinutes:60})],staff,{...input,time:"17:30"}).nextTime,null);
 assert.deepEqual(exploreOrderSchedule(rows,staff,{...input,time:"11:00"}),{overlaps:[],nextTime:null});
});
