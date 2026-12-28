import {test} from "node:test";
import assert from "node:assert/strict";
import {emptyBatchVisit,parseBatchVisits,prepareBatchVisits} from "../lib/agenda-batch.ts";
import {agendaEditHistory,restorableAgendaEdit} from "../lib/agenda-edit-history.ts";
import {customerHierarchy,hierarchySelection} from "../lib/customer-hierarchy.ts";
const customers=[{id:"cli1",name:"PREFEITURA",address:"Matriz",status:"Ativo"},{id:"cli2",name:"CESINHA",address:"Rua Sergipe, 406",status:"Ativo"}];
const structures=[{id:"u1",name:"CEMITÉRIO",customerId:"cli1",category:"Unidade",address:"Rua Nossa Senhora da Paz"},{id:"u2",name:"UBS",customerId:"cli1",category:"Unidade"}];
const staff=[{id:"tec1",name:"Tiago",status:"Ativo"}];
const now=new Date("2026-12-28T22:00:00Z");
const row=(key="test-visit-0001",overrides={})=>({...emptyBatchVisit(key,"2026-12-29","Tiago"),customerId:"cli1",structureId:"u1",address:"Rua Nossa Senhora da Paz",time:"14:00",service:"Corretiva",duration:120,...overrides});
const prepare=(visits,orders=[])=>prepareBatchVisits(visits,customers,structures,staff,orders,now);
test("lote gera IDs únicos, locais separados, sem notificações e confirma repetição pelo token",()=>{
 const rows=[row(),row("test-visit-0002",{customerId:"cli2",structureId:"",address:"Rua Sergipe, 406",time:"16:00"})];
 const a=prepare(rows);assert.equal(a.additions.length,2);assert.equal(new Set(a.confirmed).size,2);
 assert.equal(a.additions[0].customerId,"cli1");assert.equal(a.additions[0].structureId,"u1");assert.equal(a.additions[1].customerId,"cli2");
 assert.equal(a.additions[0].whatsappUpdatesEnabled,false);assert.equal(prepare(rows,a.additions).additions.length,0);
 assert.throws(()=>prepare([row(undefined,{address:"Outro"})],a.additions),/já existe/);
});
test("lote rejeita vínculo errado, cliente ausente, conflito e duplicidade",()=>{
 assert.throws(()=>prepare([row(undefined,{customerId:"cli2"})]),/vínculo inválido/);
 assert.throws(()=>prepare([row(undefined,{customerId:""})]),/cliente ativo/);
 assert.throws(()=>prepare([row(),row("test-visit-0002",{time:"15:00",structureId:"u2"})]),/Conflito/);
 assert.throws(()=>prepare([row(),row("test-visit-0002")]),/Já existe/);
});
test("interpretação local não vincula cliente automaticamente",()=>{
 let i=0;const rows=parseBatchVisits("Cesinha, amanhã às 16h, manutenção corretiva\nCemitério, amanhã às 14h, manutenção corretiva","2026-12-29","Tiago",customers,structures,()=>String(++i),now);
 assert.equal(rows.length,2);assert.equal(rows[0].time,"16:00");assert.equal(rows[0].customerId,"");assert.equal(rows[1].customerId,"");
});
test("unidade sem endereço não usa endereço da matriz",()=>{
 const nodes=customerHierarchy(customers[0],structures,customers);
 assert.equal(hierarchySelection(customers[0],nodes,"u1").address,"Rua Nossa Senhora da Paz");
 assert.equal(hierarchySelection(customers[0],nodes,"u2").address,"");
});
test("histórico restaura somente para revisão e não oferece restauração após check-in",()=>{
 const before={date:"2026-12-29",time:"14:00",tech:"Tiago",status:"Agendada",address:"A"},after={...before,time:"16:00",address:"B"};
 const events=agendaEditHistory(before,after,"2026-12-28T22:00:00Z","Admin");
 assert.equal(events.length,1);assert.equal(restorableAgendaEdit({...after,agendaEditHistory:events}).before.address,"A");
 assert.equal(restorableAgendaEdit({...after,agendaEditHistory:events,checkInAt:"2026-12-29T16:00:00Z"}),undefined);
});
test("o servidor valida o lote e preserva histórico contra alterações do navegador",async()=>{
 const {prepareOperationalState}=await import("../lib/operational-ledger.ts");
 const actor={username:"admin",displayName:"Admin",can:()=>true};
 const base={_revision:1,customers,moduleRecords:{"Unidades e setores":structures,Funcionários:staff},serviceOrders:[]};
 const {additions}=prepare([row()]);
 const saved=prepareOperationalState(base,{...base,serviceOrders:additions},actor,now.toISOString());
 assert.equal(saved.serviceOrders.length,1);
 const moved=prepareOperationalState(saved,{...saved,serviceOrders:[{...saved.serviceOrders[0],time:"15:00",agendaEditHistory:[{before:{tech:"FALSO"}}]}]},actor,now.toISOString());
 assert.equal(moved.serviceOrders[0].agendaEditHistory.length,1);
 assert.equal(moved.serviceOrders[0].agendaEditHistory[0].before.time,"14:00");
 assert.equal(moved.serviceOrders[0].agendaEditHistory[0].by,"Admin");
});
test("sugestões não presumem jornada e informam apenas intervalos reais",async()=>{
 const {suggestBatchTime,batchTravelReview}=await import("../lib/agenda-batch.ts");
 const visit=row(undefined,{time:""});
 assert.equal(suggestBatchTime(visit,[],staff,[],now),null);
 const active=[{...staff[0],employeeRole:"Técnico",workdayStart:"08:00",workdayEnd:"18:00"}];
 assert.equal(suggestBatchTime(visit,[],active,[],now),"08:00");
 assert.equal(batchTravelReview([row(),row("test-visit-0002",{time:"16:15",address:"Rua Sergipe"})])[0].gap,15);
});
