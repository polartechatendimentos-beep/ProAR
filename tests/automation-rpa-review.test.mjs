import assert from "node:assert/strict";
import test from "node:test";
import {rpaReviewKind,rpaReviewSummary} from "../lib/automation-rpa-review.ts";
test("classifica fila sem executar ou alterar tarefas",()=>{
 const rows=[{id:"1",status:"awaiting_approval",attempts:0},{id:"2",status:"failed",attempts:3,canRecover:true},{id:"3",status:"failed",attempts:3,canRecover:true,replacementId:"9"},{id:"4",status:"queued",attempts:0,waitingPredecessor:true},{id:"5",status:"running",attempts:1},{id:"6",status:"succeeded",attempts:1},{id:"7",status:"cancelled",attempts:0},{id:"8",status:"failed",attempts:4}];
 const before=structuredClone(rows);
 assert.deepEqual(rpaReviewSummary(rows),{approval:1,recoverable:1,failure:1,waiting:1,running:1,closed:2,unknown:1});
 assert.deepEqual(rows,before);assert.equal(rpaReviewKind({...rows[0],status:"unexpected"}),"unknown");
});
