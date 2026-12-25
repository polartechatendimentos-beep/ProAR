import test from "node:test";import assert from "node:assert/strict";
import {parseFlowMonitorRows,summarizeFlowMonitor,flowMonitorReason} from "../lib/automation-flow-monitor.ts";
const row={id:"flow1",name:"Fluxo",enabled:true,total:7,completed:2,pending:1,approval:1,ignored:1,rejected:1,failed:1,other:0,overdue:1,lastAt:"2026-12-24T12:00:00.000Z",lastStatus:"rejected"};
test("per-flow monitor reconciles all real statuses and separates rejection from errors",()=>{
 const rows=parseFlowMonitorRows([row]);assert.equal(rows.length,1);const summary=summarizeFlowMonitor(rows);assert.equal(summary.completed,2);assert.equal(summary.pending,2);assert.equal(summary.failed,1);assert.equal(summary.rejected,1);assert.match(flowMonitorReason("rejected"),/não equivale a falha/);
});
test("incomplete or ambiguous flow aggregates are not represented as zero",()=>{
 assert.equal(parseFlowMonitorRows([{...row,total:8}]),null);assert.equal(parseFlowMonitorRows([{...row,overdue:3}]),null);assert.equal(parseFlowMonitorRows([row,row]),null);assert.equal(parseFlowMonitorRows([{...row,lastAt:null}]),null);
 const empty={...row,total:0,completed:0,pending:0,approval:0,ignored:0,rejected:0,failed:0,other:0,overdue:0,lastAt:null,lastStatus:null};assert.equal(parseFlowMonitorRows([empty])[0].total,0);
});
test("server report scopes both runs and flows, excludes simulations and rejects unauthorized tenant",async()=>{
 const {readFile}=await import("node:fs/promises");const source=await readFile(new URL("../app/api/automation/flow-monitor/route.ts",import.meta.url),"utf8");
 assert.match(source,/s\.role!=="Administrador"\|\|s\.companyId!==company/);
 assert.match(source,/proar_automation_runs WHERE company_id=\$1 AND mode='live'/);
 assert.match(source,/WHERE f\.company_id=\$1/);assert.doesNotMatch(source,/export async function POST/);
});
