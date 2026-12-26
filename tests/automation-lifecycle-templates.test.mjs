import assert from "node:assert/strict";
import {test} from "node:test";
import {customerLifecycleTemplates} from "../lib/automation-lifecycle-templates.ts";
import {parseAdvanced,evaluateAdvanced} from "../lib/automation-advanced.ts";
test("modelos de ciclo do cliente começam pausados e usam tarefas ou aprovações internas",()=>{
 assert.equal(customerLifecycleTemplates.length,6);
 for(const template of customerLifecycleTemplates){
  assert.equal(template.enabled,false);
  const a=parseAdvanced(template.advanced);
  assert.ok(a.onTrue.length>0);
  assert.ok(a.onTrue.every(s=>["task","approval"].includes(s.kind)));
  assert.equal(a.onFalse.length,0);
  assert.equal(template.action.title,a.onTrue[0].title);
 }
 const post=customerLifecycleTemplates[0].advanced;
 assert.equal(evaluateAdvanced(post,{status:"Concluída"}).matched,true);
 assert.equal(evaluateAdvanced(post,{status:"Pendente"}).matched,false);
 assert.equal(evaluateAdvanced(post,{status:"Concluída"}).steps[1].delayMinutes,1440);
});
test("retorno comercial reaproveita o evento existente sem disparo externo",()=>{
 const followup=customerLifecycleTemplates.find(template=>template.name==="Orçamento: retorno comercial");
 assert.equal(followup.trigger,"orcamento.status_alterado");
 assert.equal(followup.enabled,false);
 assert.equal(evaluateAdvanced(followup.advanced,{status:"Cancelado"}).steps.length,0);
 const match=evaluateAdvanced(followup.advanced,{status:"Enviado"});
 assert.deepEqual(match.steps.map(({kind,delayMinutes})=>({kind,delayMinutes})),[{kind:"task",delayMinutes:2880}]);
});
