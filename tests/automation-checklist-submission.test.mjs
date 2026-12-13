import test from "node:test";
import assert from "node:assert/strict";
import {assetChecklistContext,checklistItems} from "../lib/automation-asset-checklist.ts";
import {normalizeSubmission,readSubmissionFile,decisionAllowed} from "../lib/automation-checklist-submission.ts";
const ctx={...assetChecklistContext([{id:"A",customerId:"C"}],[{id:"O",customerId:"C",status:"Em andamento",equipmentIds:["A"]}],"A","O"),contextHash:"a".repeat(64)};
const raw={version:1,requestId:"00000000-0000-4000-8000-000000000001",assetId:"A",orderId:"O",contextHash:ctx.contextHash,criticality:"high",reason:"Referência para conferência",answers:checklistItems.map(i=>({id:i.id,status:"ok",note:""}))};
test("arquivo estável, normalizado e vinculado a versão do contexto",()=>{
 const s=normalizeSubmission(raw,ctx);assert.deepEqual(readSubmissionFile(JSON.stringify(s),ctx),s);
 assert.equal(s.requestId,raw.requestId);
 for(const patch of [{contextHash:"b".repeat(64)},{version:2},{assetId:"B"},{requestId:"bad"},{answers:raw.answers.map((a,i)=>i===0?{...a,status:"pending"}:a)}])assert.throws(()=>normalizeSubmission({...raw,...patch},ctx));
 assert.throws(()=>readSubmissionFile("{",ctx));
});
test("segregação de autoria, decisões justificadas e estados terminais",()=>{
 const s=normalizeSubmission(raw,ctx);
 assert.deepEqual(decisionAllowed("Autor","Revisor","pending",s,"accepted","Conferido"),{decision:"accepted",reason:"Conferido",closesOrder:false});
 for(const args of [["Autor","autor","pending",s,"accepted","Conferido"],["Autor","Revisor","accepted",s,"returned","Motivo"],["Autor","Revisor","pending",s,"accepted"," "]])assert.throws(()=>decisionAllowed(...args));
});
test("não conformidade ou criticidade não classificada somente permite devolução",()=>{
 for(const s of [normalizeSubmission({...raw,criticality:"unclassified",reason:""},ctx),normalizeSubmission({...raw,answers:raw.answers.map((a,i)=>i===0?{...a,status:"issue",note:"Pendente de conferência"}:a)},ctx)]){
  assert.throws(()=>decisionAllowed("autor","revisor","pending",s,"accepted","Motivo"));
  assert.equal(decisionAllowed("autor","revisor","pending",s,"returned","Reavaliar").closesOrder,false);
 }
});
