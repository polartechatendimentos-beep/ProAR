import test from "node:test";
import assert from "node:assert/strict";
import {applyOperationalReview,contractualSlaState,hasOpenIncident} from "../lib/mobile-operational-review.ts";
import {requestCompletionReview,decideCompletionReview,assertCompletionReview} from "../lib/mobile-completion-review.ts";
const now="2026-12-13T12:00:00.000Z",order={id:"O",status:"Em andamento",fieldVersion:0};
test("prazo explícito, histórico e distinção de data agendada",()=>{
 const cmd={action:"record-contract-sla",requestId:"R1",date:"2026-12-13",time:"10:00",reason:"Cláusula de conclusão 5.1"};
 assert.equal(contractualSlaState({...order,date:"2026-12-01"},now).state,"missing");
 assert.throws(()=>applyOperationalReview(order,cmd,"tecnico",false,now));
 const next=applyOperationalReview(order,cmd,"gestor",true,now);
 assert.equal(next.fieldContractSla.dueAt,"2026-12-13T13:00:00.000Z");
 assert.equal(contractualSlaState(next,now).state,"due");
 assert.equal(contractualSlaState(next,"2026-12-13T14:00:00.000Z").state,"overdue");
 assert.equal(contractualSlaState({...next,status:"Concluída",checkOutAt:"2026-12-13T13:00:00.000Z"},"2026-12-13T14:00:00.000Z").state,"met");
 assert.equal(contractualSlaState({...next,status:"Concluída"},now).state,"review");
 assert.equal(applyOperationalReview(next,{...cmd,date:"2026-12-14"},"gestor",true,now).fieldSlaHistory.length,1);
 assert.throws(()=>applyOperationalReview(order,{...cmd,date:"2026-02-30"},"gestor",true,now));
});
test("ocorrência exige resolução independente e bloqueia aprovação supervisionada",()=>{
 const next=applyOperationalReview(order,{action:"report-incident",requestId:"I1",reason:"Ocorrência para avaliação do responsável"},"autor",false,now);
 assert.equal(hasOpenIncident(next),true);
 const pending={...next,fieldCompletionReview:requestCompletionReview(next,"autor",now)};
 assert.throws(()=>decideCompletionReview(pending,"gestor",true,"Conferência documental",now));
 const cmd={action:"resolve-incident",requestId:"I2",targetId:"I1",reason:"Ação corretiva conferida"};
 assert.throws(()=>applyOperationalReview(next,cmd,"autor",true,now));
 assert.throws(()=>applyOperationalReview(next,cmd,"tecnico",false,now));
 const resolved=applyOperationalReview(next,cmd,"gestor",true,now);
 assert.equal(hasOpenIncident(resolved),false);
 assert.equal(resolved.fieldIncidents[0].resolvedBy,"gestor");
 assert.throws(()=>applyOperationalReview(resolved,cmd,"gestor",true,now));
});

test("histórico inválido ou incidente aberto bloqueia conclusão inclusive sem revisão opcional",()=>{
 const incident={id:"I1",description:"Ocorrência para avaliação",status:"open",reportedBy:"autor",reportedAt:now};
 const resolved={...incident,status:"resolved",resolvedBy:"supervisor",resolvedAt:now,resolution:"Ação corretiva conferida"};
 assert.equal(hasOpenIncident(order),false);
 assert.equal(hasOpenIncident({...order,fieldIncidents:[]}),false);
 assert.equal(hasOpenIncident({...order,fieldIncidents:[resolved]}),false);
 for(const invalid of [null,{},[null],[incident],[resolved,resolved],[{...resolved,resolvedBy:" AUTOR "}],[{...resolved,resolvedAt:"inválido"}],[{...resolved,resolution:""}]]){
  const unsafe={...order,fieldIncidents:invalid};
  assert.equal(hasOpenIncident(unsafe),true);
  assert.throws(()=>assertCompletionReview(unsafe,unsafe));
  const pending={...unsafe,fieldCompletionReview:requestCompletionReview(unsafe,"autor",now)};
  assert.throws(()=>decideCompletionReview(pending,"gestor",true,"Conferência documental",now));
 }
 assert.doesNotThrow(()=>assertCompletionReview(order,{...order,status:"Concluída"}));
 assert.doesNotThrow(()=>assertCompletionReview({...order,fieldIncidents:[resolved]},{...order,fieldIncidents:[resolved],status:"Concluída"}));
 assert.throws(()=>assertCompletionReview({...order,fieldCompletionReview:{status:"accepted"}},order));
});
