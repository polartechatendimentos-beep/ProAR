import test from "node:test";
import assert from "node:assert/strict";
import {businessReview} from "../lib/automation-business-review.ts";
const today="2026-12-12";
const t={id:"F1",transactionType:"Receber",status:"Em aberto",value:100,dueDate:"2026-12-10"};
test("visão agrega fontes, exclui duplicados e sinaliza referências sem inventar criticidade",()=>{
 const assets=[{id:"A",nextMaintenanceDate:"2026-12-11",permanentLabelCode:"A1"},{id:"B",nextMaintenanceDate:today},{id:"C",status:"Inativo"},{id:"D"},{id:"D"}];
 const orders=[{id:"1",status:"Agendada",date:"2026-12-11",employeeId:"E",equipmentIds:["A"]},{id:"2",status:"Em andamento",date:today,employeeId:"E",techId:"X",equipmentId:"C"},{id:"3",status:"Agendada",date:"bad"},{id:"4",status:"Concluída"},{id:"5",status:"Rascunho"},{id:"6",status:"Cancelada"},{id:"7",status:"Outro"},{id:"8",status:"Agendada"},{id:"8",status:"Agendada"}];
 const before=structuredClone({assets,orders}),r=businessReview([t],orders,assets,today);
 assert.equal(r.finance.receiveCents,10000);assert.equal(r.finance.overdueReceiveCents,10000);
 assert.deepEqual(r.assets,{eligible:2,inactive:1,excluded:2,maintenanceOverdue:1,maintenanceToday:1,maintenanceUndated:0,withoutLabel:1});
 assert.deepEqual(r.orders,{active:3,lateScheduled:1,scheduledToday:1,unscheduled:1,unassigned:2,assetReview:2,excluded:2,otherStatus:1});
 assert.equal(r.persisted,false);assert.deepEqual({assets,orders},before);
});
test("fonte vazia não gera pendências fictícias; data inválida é rejeitada",()=>{
 const r=businessReview([],[],[],today);assert.equal(r.orders.active,0);assert.equal(r.assets.eligible,0);assert.equal(r.finance.receiveCents,0);
 assert.throws(()=>businessReview([],[],[],"2026-02-30"));
});
