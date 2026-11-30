import test from "node:test";
import assert from "node:assert/strict";
import {pmocOrderFitsPlan,pmocVisitAssessment,pmocVisitQueue} from "../lib/pmoc-visit-monitor.ts";
const today="2026-12-15";
const plan={id:"PMOC-1",client:"Cliente Teste",customerId:"C1",unit:"Unidade 1",unitId:"U1",startsAt:"2026-10-01",periodicity:"Mensal",equipmentIds:[]};
const order={id:"OS-1",client:plan.client,customerId:"C1",unit:"Unidade 1",unitId:"U1",date:"2026-12-20",status:"Agendada"};

test("prazo vencido sem visita é mostrado, e OS futura explícita é remarcada sem mudar a data prevista",()=>{
 const pending=pmocVisitAssessment(plan,[order],today);
 assert.equal(pending.status,"Vencida");
 assert.equal(pending.evidence,"Sem histórico confirmável");
 const rescheduled=pmocVisitAssessment({...plan,plannedVisitOrderId:"OS-1"},[order],today);
 assert.equal(rescheduled.status,"Remarcada");
 assert.equal(rescheduled.due,"2026-11-01");
 assert.equal(rescheduled.plannedOn,"2026-12-20");
 assert.equal(rescheduled.lastConfirmed,undefined);
 assert.equal(pmocVisitAssessment({...plan,plannedVisitOrderId:"OS-1"},[{...order,status:"Pendente"}],today).status,"Vencida");
});
test("outra unidade e cancelamentos nunca são prova, mesmo quando vinculados",()=>{
 const candidate={...plan,plannedVisitOrderId:"OS-1"};
 for(const changed of [{unitId:"U9"},{customerId:"C9"},{status:"Cancelada"},{status:"Rascunho"}]){
  assert.equal(pmocOrderFitsPlan(candidate,{...order,...changed}),false);
  assert.equal(pmocVisitAssessment(candidate,[{...order,...changed}],today).status,"Vencida");
 }
 const past={...order,date:"2026-11-15",status:"Concluída"};
 assert.equal(pmocVisitAssessment(candidate,[past],today).status,"Vencida");
});
test("execução documentada vira histórico, usando dia local; data marcada e execução incompleta não contam",()=>{
 const candidate={...plan,plannedVisitOrderId:"OS-1"};
 const past={...order,date:"2026-12-12",status:"Concluída",pmocExecutions:[{createdAt:"2026-12-15T00:30:00.000Z",equipment:"EVAP-1",services:["Inspeção"]}]};
 const done=pmocVisitAssessment(candidate,[past],today);
 assert.equal(done.status,"Em dia");
 assert.equal(done.lastConfirmed,"2026-12-14");
 assert.equal(done.due,"2027-01-14");
 assert.equal(done.evidence,"Execução registrada na OS");
 assert.equal(pmocVisitAssessment(candidate,[{...past,status:"Agendada"}],today).status,"Vencida");
 assert.equal(pmocVisitAssessment(candidate,[{...past,pmocExecutions:[{createdAt:"2026-12-15",equipment:"EVAP-1",services:[]}]}],today).status,"Vencida");
});
test("cronograma ainda futuro sem histórico se separa de plano em dia; filas ordenam por ação e ignoram suspensão",()=>{
 const recent={...plan,id:"P2",startsAt:"2026-12-01"};
 const manual={...plan,id:"P3",lastServiceAt:"2026-12-01"};
 const inactive={...plan,id:"P4",status:"Suspenso"};
 assert.equal(pmocVisitAssessment(recent,[],today).status,"Sem histórico confirmável");
 assert.equal(pmocVisitAssessment(manual,[],today).status,"Em dia");
 assert.equal(pmocVisitAssessment(manual,[],today).evidence,"Data informada no plano");
 assert.deepEqual(pmocVisitQueue([recent,manual,inactive,plan],[],today).map(x=>x.plan.id),["PMOC-1","P2","P3"]);
});
