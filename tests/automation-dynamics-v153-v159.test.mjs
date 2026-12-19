import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {automationTriggerLabels,triggers} from "../lib/automation-trigger-catalog.ts";
import {parseDefinition} from "../lib/automation-definition.ts";
import {previewAutomationDraft} from "../lib/automation-draft-preview.ts";
import {canConfirmNoAutomationWarnings,reviewAutomationCycle} from "../lib/automation-health-review.ts";

const action={kind:"task",title:"Conferir OS",detail:"Usar registro fictício"};
const draft={name:"Revisar OS",trigger:"os.status_alterado",condition:{field:"status",equals:"Concluída"},action,enabled:false,fromStatus:"Em execução"};
const example={previousStatus:"Em execução",status:"Concluída",category:"Preventiva"};
const step={...action,responsible:"Equipe",slaMinutes:90,delayMinutes:15};

test("catálogo é compartilhado entre editor e validação de gatilhos",()=>{
 assert.equal(triggers.length,36);
 assert.equal(new Set(triggers).size,triggers.length);
 for(const trigger of triggers){assert.ok(automationTriggerLabels[trigger]);assert.equal(parseDefinition({...draft,trigger}).trigger,trigger);}
 assert.throws(()=>parseDefinition({...draft,trigger:"execucao.externa"}));
});

test("prévia local respeita transição, filtro e condição e não altera definição",()=>{
 const snapshot=JSON.stringify(draft),result=previewAutomationDraft(draft,example);
 assert.equal(result.branch,"main");
 assert.equal(result.enabled,false);
 assert.deepEqual(result.steps,[{kind:"task",title:"Conferir OS",delayMinutes:0,slaMinutes:0}]);
 assert.equal(previewAutomationDraft(draft,{...example,previousStatus:"Concluída "}).reason,"unchanged");
 assert.equal(previewAutomationDraft(draft,{...example,previousStatus:"Aberta"}).reason,"previous_mismatch");
 assert.equal(previewAutomationDraft(draft,{...example,status:"Agendada"}).reason,"condition_mismatch");
 assert.equal(JSON.stringify(draft),snapshot);
});

test("prévia respeita AND/OR, igualdade, ausência, ordem das etapas e prazos condicionais",()=>{
 const advanced={join:"all",rules:[{field:"status",operator:"eq",equals:"Concluída"},{field:"category",operator:"ne",equals:"Dispensada"}],
   onTrue:[step,{...step,kind:"approval",title:"Liberar relatório"}],onFalse:[{...step,title:"Revisar dados"}]};
 const sample={...draft,advanced};
 for(const category of ["","Dispensada"]){
  const result=previewAutomationDraft(sample,{...example,category});
  assert.equal(result.branch,"alternative");
  assert.equal(result.steps[0].title,"Revisar dados");
 }
 assert.equal(previewAutomationDraft({...sample,advanced:{...advanced,onFalse:[]}},{...example,category:""}).reason,"no_steps");
 const result=previewAutomationDraft({...sample,advanced:{...advanced,join:"any"}},{...example,category:""});
 assert.deepEqual(result.steps.map(s=>s.title),["Conferir OS","Liberar relatório"]);
 assert.equal(result.steps[1].kind,"approval");
 assert.equal(result.steps[0].delayMinutes,15);
 assert.equal(result.steps[0].slaMinutes,90);
 assert.throws(()=>previewAutomationDraft({...sample,advanced:{...advanced,onTrue:[{...step,delayMinutes:-1}]}},example));
 assert.throws(()=>previewAutomationDraft(sample,{...example,status:"a".repeat(121)}));
});

test("caminho da prévia usa funções puras, sem API, persistência nem integração",()=>{
 for(const path of ["app/automacoes/AutomationDraftPreview.tsx","lib/automation-draft-preview.ts","lib/automation-definition.ts"]){
  const code=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|automationSql)\b/);
 }
 assert.match(readFileSync(new URL("../app/automacoes/page.tsx",import.meta.url),"utf8"),/<AutomationDraftPreview draft=\{draft\}\/>/);
});

test("monitoramento só anuncia ausência de alerta com um ciclo recente confirmado",()=>{
 const started="2026-12-19T00:00:00Z",now="2026-12-19T00:05:00Z";
 const ok={status:"success",lastStartedAt:started,lastSuccessAt:"2026-12-19T00:01:00Z",stale:false};
 assert.equal(reviewAutomationCycle(ok,now),"success");
 assert.equal(reviewAutomationCycle(ok,"2026-12-19T00:16:00Z"),"stale");
 assert.equal(reviewAutomationCycle({...ok,status:"failed"},now),"failed");
 assert.equal(reviewAutomationCycle({...ok,status:"running"},now),"running");
 assert.equal(reviewAutomationCycle({...ok,status:"other"},now),"unknown");
 assert.equal(reviewAutomationCycle({...ok,lastSuccessAt:"2026-12-19T00:00:00.000-03:00"},now),"unknown");
 assert.equal(reviewAutomationCycle(null,now),"unknown");
 const signals=[{severity:"info",total:"3"},{severity:"warning",total:"0"}];
 assert.equal(canConfirmNoAutomationWarnings("success",signals,false),true);
 for(const cycle of ["unknown","stale","failed","running"])assert.equal(canConfirmNoAutomationWarnings(cycle,signals,false),false);
 assert.equal(canConfirmNoAutomationWarnings("success",signals,true),false);
 assert.equal(canConfirmNoAutomationWarnings("success",[],false),false);
 assert.equal(canConfirmNoAutomationWarnings("success",[{severity:"warning",total:"1"}],false),false);
 assert.equal(canConfirmNoAutomationWarnings("success",[{severity:"wat",total:"0"}],false),false);
 assert.equal(canConfirmNoAutomationWarnings("success",[{severity:"warning",total:""}],false),false);
});
