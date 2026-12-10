import {test} from "node:test";
import assert from "node:assert/strict";
import {agendaTvDays,agendaTvMode,agendaTvStatus,agendaTvTime,agendaTvWeekLabel} from "../lib/agenda-tv.ts";

const sample=(values={})=>({id:"1",companyId:"polartech",date:"2026-12-10",time:"08:00",status:"Agendada",estimatedDurationMinutes:120,...values});
test("a semana da TV começa segunda, separa empresas e não inclui rascunhos ou cancelamentos",()=>{
 const list=[sample({id:"6",time:""}),sample({id:"5",time:"10:30"}),sample(),sample({id:"2",companyId:"outra"}),sample({id:"3",status:"Cancelada"}),sample({id:"4",status:"Rascunho"}),sample({id:"7",status:"Concluída",date:"2026-12-09"})];
 const days=agendaTvDays(list,"2026-12-10","Semana","polartech");
 assert.equal(days.length,7);
 assert.equal(days[0].date,"2026-12-07");
 assert.equal(days[6].date,"2026-12-13");
 assert.deepEqual(days[3].orders.map(x=>x.id),["1","5","6"]);
 assert.equal(days[2].orders[0].id,"7");
 assert.deepEqual(agendaTvDays(list,"2026-12-10","Dia","polartech").map(x=>x.date),["2026-12-10"]);
 assert.equal(agendaTvWeekLabel(days.map(x=>x.date)),"7 a 13 de dezembro de 2026");
});
test("a TV não inventa hora de término nem execução",()=>{
 assert.equal(agendaTvTime(sample()),"08:00 – 10:00");
 assert.equal(agendaTvTime(sample({estimatedDurationMinutes:undefined})),"08:00");
 assert.equal(agendaTvTime(sample({time:"25:00"})),"A definir");
 assert.equal(agendaTvStatus(sample()).tone,"scheduled");
 assert.deepEqual(agendaTvStatus(sample({status:"Em atendimento"})),{label:"Em execução",tone:"active"});
 assert.equal(agendaTvMode("semana"),"Semana");
 assert.equal(agendaTvMode("invalido"),null);
});
