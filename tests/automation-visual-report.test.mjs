import assert from "node:assert/strict";
import {test} from "node:test";
import {reorderAutomationStep,operationalRunReport,operationalReportCsv} from "../lib/automation-visual-report.ts";
test("reorders only the selected branch, preserving source",()=>{
 const a={join:"all",rules:[],onTrue:[{title:"A"},{title:"B"}],onFalse:[{title:"C"}]};
 const b=reorderAutomationStep(a,"onTrue",0,1);assert.deepEqual(b.onTrue.map(x=>x.title),["B","A"]);assert.equal(a.onTrue[0].title,"A");assert.equal(b.onFalse,a.onFalse);
 assert.equal(reorderAutomationStep(a,"onTrue",0,9),a);
});
test("operational reports separate tests and protect CSV formula cells",()=>{
 const base={id:"1",flowId:"f",mode:"live",status:"completed",responsible:"=SUM(1+1)",createdAt:"2026-12-09",title:"Internal"};
 const r=operationalRunReport([base,{...base,id:"2",mode:"test"},{...base,id:"3",status:"pending_task",overdue:true}]);
 assert.equal(r.rows.length,2);assert.equal(r.completed,1);assert.equal(r.overdue,1);assert.equal(r.groups[0].pending,1);
 const csv=operationalReportCsv(r.rows,()=>"+formula");assert.ok(csv.includes("'+formula"));assert.ok(csv.includes("'=SUM(1+1)"));assert.ok(!csv.includes("Internal"));
});
