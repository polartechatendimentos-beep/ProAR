import test from "node:test";
import assert from "node:assert/strict";
import {workStageQueue,simulateWorkStage} from "../lib/work-stage-schedule.ts";
const stages=["INÍCIO DE OBRA","AG. FRIGORÍGENA","AG. ACABAMENTO","SERVIÇO CONCLUÍDO"];
const row=(id,status,common=false)=>({id,status,common});
test("stage queue counts the actual current stage once and separates common areas",()=>{
 const q=workStageQueue([row("1",stages[1]),row("1",stages[1]),row("2",stages[2]),row("lobby",stages[1],true),row("3",stages[3]),row("4","STATUS NÃO IDENTIFICADO"),row("5",stages[0]),row("5",stages[2]),row("hall",stages[3],true)],stages,stages[3]);
 assert.deepEqual(q.rows,[{stage:stages[0],units:0,common:0},{stage:stages[1],units:1,common:1},{stage:stages[2],units:1,common:0}]);
 assert.equal(q.done,1);assert.equal(q.commonDone,1);assert.equal(q.unknown,1);assert.equal(q.ambiguous,1);
});
test("five houses at two per day finish on the third working day",()=>{
 const r=simulateWorkStage(5,2,"2026-12-25","2026-12-28");
 assert.deepEqual(r,{ok:true,workDays:3,effectiveStart:"2026-12-25",finish:"2026-12-29",targetWorkDays:2,requiredRate:2.5,targetMet:false});
});
test("Saturday is included only when explicitly selected",()=>{
 const a=simulateWorkStage(5,2,"2026-12-25","2026-12-28",true);
 assert.equal(a.finish,"2026-12-28");assert.equal(a.targetMet,true);assert.equal(a.targetWorkDays,3);assert.equal(a.requiredRate,1.67);
 const b=simulateWorkStage(2,2,"2026-12-27","");
 assert.equal(b.effectiveStart,"2026-12-28");assert.equal(b.finish,"2026-12-28");
});
test("empty queues have no invented completion dates",()=>{
 const r=simulateWorkStage(0,0,"2026-12-26","");
 assert.equal(r.ok,true);assert.equal(r.workDays,0);assert.equal(r.finish,null);
});
test("invalid dates, rates and unrealistic spans cannot produce a projection",()=>{
 for(const args of [[1,0,"2026-12-26",""],[1,NaN,"2026-12-26",""],[1,2,"2026-02-30",""],[1,2,"2026-12-26","2026-12-01"],[100000,0.01,"2026-12-26",""],[-1,2,"2026-12-26",""]])assert.equal(simulateWorkStage(...args).ok,false);
});
test("weekend-only target does not imply capacity or a feasible deadline",()=>{
 const r=simulateWorkStage(2,2,"2026-12-26","2026-12-27");
 assert.equal(r.ok,true);assert.equal(r.targetWorkDays,0);assert.equal(r.requiredRate,null);assert.equal(r.targetMet,false);
});
