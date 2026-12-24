import test from "node:test";import assert from "node:assert/strict";import {buildWorkTodaySummary,workDailyLog} from "../lib/work-operations.ts";
const progress=s=>s==="SERVIÇO CONCLUÍDO"?100:s==="INÍCIO DE OBRA"?0:50;
test("obra resume execução ocorrências e próximas ações",()=>{const now=Date.parse("2026-10-03T12:00:00Z");const r=buildWorkTodaySummary([{status:"SERVIÇO CONCLUÍDO",updatedAt:"2026-10-03T10:00:00Z"},{status:"AG. FRIGORÍGENA",updatedAt:"2026-09-20T10:00:00Z",incidents:[{}]},{status:"INÍCIO DE OBRA"}],progress,now);assert.equal(r.completed,1);assert.equal(r.inProgress,1);assert.equal(r.notStarted,1);assert.equal(r.incidents,1);assert.equal(r.stale,1);assert.equal(r.nextActions.length,2)});
test("diário inclui somente alterações do dia",()=>{const r=workDailyLog([{status:"x",history:[{createdAt:"2026-10-03T09:00:00.000Z",status:"A"},{createdAt:"2026-10-02T09:00:00.000Z",status:"B"}]}],new Date("2026-10-03T12:00:00Z"));assert.equal(r.length,1);assert.equal(r[0].status,"A")});
console.log("work-operations.test.mjs: ok");
import {workMatchesPriority,workPriorityGroups,workUpdateState} from "../lib/work-operations.ts";
test("aliases de exaustor aparecem em uma única etapa sem alterar registros",()=>{
 const rows=[{status:"AG. EXAUSTOR",block:"A",updatedAt:"2026-09-20T10:00:00Z"},{status:"ag_exaustor",block:"A",updatedAt:"2026-09-21T10:00:00Z"},{status:"ag_exautor",block:"B"},{status:"FIM",block:"A",updatedAt:"2026-09-20T10:00:00Z"}];
 const before=JSON.stringify(rows),now=Date.parse("2026-10-03T12:00:00Z");
 const summary=buildWorkTodaySummary(rows,s=>s==="AG. EXAUSTOR"?70:100,now);
 assert.deepEqual(summary.nextActions,[{status:"AG. EXAUSTOR",count:3,progress:70}]);
 assert.equal(summary.completed,1);assert.equal(summary.inProgress,3);assert.equal(summary.stale,2);assert.equal(summary.missingDate,1);
 assert.deepEqual(workPriorityGroups(rows,now),[{block:"A",status:"AG. EXAUSTOR",stale:2,missingDate:0},{block:"B",status:"AG. EXAUSTOR",stale:0,missingDate:1}]);
 assert.equal(JSON.stringify(rows),before);
});
test("prioridade separa data ausente, andamento, concluída e ocorrência",()=>{
 const now=Date.parse("2026-10-03T12:00:00Z");
 assert.equal(workUpdateState({status:"AG. ACABAMENTO",updatedAt:"invalid"},now),"missingDate");
 assert.equal(workUpdateState({status:"AG. ACABAMENTO",updatedAt:"2026-10-04T12:00:00Z"},now),"missingDate");
 assert.equal(workUpdateState({status:"AG. ACABAMENTO",updatedAt:"2026-09-26T12:00:00Z"},now),"recent");
 assert.equal(workMatchesPriority({status:"SERVIÇO CONCLUÍDO",incidents:[{}]},"incidents",now),true);
 assert.equal(workMatchesPriority({status:"FIM",updatedAt:"2025-01-01"},"stale",now),false);
 assert.equal(workMatchesPriority({status:"INÍCIO DE OBRA"},"inProgress",now),false);
 assert.equal(workMatchesPriority({status:"ag_exaustor"},"inProgress",now),true);
});
test("diário usa o dia de Brasília e ignora horários inválidos",()=>{
 const r=workDailyLog([{history:[{createdAt:"2026-10-04T01:45:00Z",status:"A"},{createdAt:"2026-10-04T03:05:00Z",status:"B"},{createdAt:"invalid",status:"C"}]}],new Date("2026-10-04T02:00:00Z"));
 assert.deepEqual(r.map(x=>x.status),["A"]);
});
