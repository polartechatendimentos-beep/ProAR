import test from "node:test";
import assert from "node:assert/strict";
import {assetChecklistContext,reviewChecklist,checklistItems} from "../lib/automation-asset-checklist.ts";
const a={id:"A",customerId:"C",name:"Equipamento A"};
const o={id:"O",customerId:"C",status:"Em andamento",equipmentIds:["A"]};
const ctx=assetChecklistContext([a],[o],"A","O");
const fresh=()=>checklistItems.map(i=>({id:i.id,status:"pending",note:""}));
test("contexto exige OS ativa, IDs únicos e vínculo explícito do mesmo cliente",()=>{
 assert.equal(ctx.orderStatus,"Em andamento");assert.equal(ctx.persisted,false);
 for(const patch of [{customerId:"outro"},{equipmentIds:[]},{status:"Concluída"},{equipmentIds:["A",null]}])assert.throws(()=>assetChecklistContext([a],[{...o,...patch}],"A","O"));
 assert.throws(()=>assetChecklistContext([a,a],[o],"A","O"));assert.throws(()=>assetChecklistContext([{...a,status:"Inativo"}],[o],"A","O"));
});
test("rascunho incompleto nunca autoriza baixa; criticidade proposta exige justificativa",()=>{
 const r=reviewChecklist(ctx,"unclassified","",fresh());assert.equal(r.pending,7);assert.equal(r.complete,false);assert.equal(r.eligibleForAutomaticClosure,false);assert.equal(r.needsSupervisorReview,true);
 assert.throws(()=>reviewChecklist(ctx,"critical","",fresh()));
 const answers=fresh().map(a=>({...a,status:"ok"}));answers[0]={...answers[0],status:"issue",note:"Conferência pendente do responsável"};
 const result=reviewChecklist(ctx,"critical","Proposta para avaliação técnica",answers);assert.equal(result.issues,1);assert.equal(result.complete,true);assert.equal(result.eligibleForAutomaticClosure,false);assert.equal(result.persisted,false);
});
test("não aplicável obrigatório, não conformidade sem justificativa e duplicidade são bloqueados",()=>{
 const r=fresh();assert.throws(()=>reviewChecklist(ctx,"normal","Justificativa",r.map((x,i)=>i===0?{...x,status:"na",note:"motivo"}:x)));
 assert.throws(()=>reviewChecklist(ctx,"normal","Justificativa",r.map((x,i)=>i===0?{...x,status:"issue"}:x)));
 assert.throws(()=>reviewChecklist(ctx,"normal","Justificativa",[...r.slice(0,6),r[0]]));
});
