import test from "node:test";
import assert from "node:assert/strict";
import {observeInbox,dueVisitAlerts} from "../lib/operational-alerts.ts";

const signal=(key,value)=>({key,target:key,value});
test("histórico inicial não alerta; somente novas mensagens, uma vez por ID",()=>{
  const first=observeInbox([signal("antiga",30)],undefined,40);
  assert.deepEqual(first.added,[]);
  const second=observeInbox([signal("nova",40),signal("nova",40),signal("antiga",30)],first.cursor,40);
  assert.deepEqual(second.added.map(item=>item.key),["nova"]);
  assert.deepEqual(observeInbox([signal("nova",40)],second.cursor,40).added,[]);
  assert.deepEqual(observeInbox([signal("nova",41)],second.cursor,40).added,[]);
  const sameTime=observeInbox([signal("nova",40),signal("outra",40)],second.cursor,40);
  assert.deepEqual(sameTime.added.map(item=>item.key),["outra"]);
});
test("uma falha temporária ou lista com menos itens não reabre alertas",()=>{
  const first=observeInbox([signal("recente",20)]);
  const empty=observeInbox([],first.cursor);
  assert.deepEqual(observeInbox([signal("antiga",3),signal("recente",20)],empty.cursor).added,[]);
  assert.deepEqual(observeInbox([signal("primeiro e-mail",1)],{watermark:0,keys:[]}).added.map(row=>row.key),["primeiro e-mail"]);
});
test("agenda em horário de Brasília, antecedência configurada e sem OS já encerrada",()=>{
  const order={id:"OS-1",client:"Cliente",service:"Instalação",date:"2026-12-09",time:"10:00",status:"Agendada",appointmentReminderHours:2};
  const start=Date.parse("2026-12-09T13:00:00Z");
  assert.equal(dueVisitAlerts([order],start-7_200_001).length,0);
  assert.equal(dueVisitAlerts([order],start-7_200_000)[0].start,start);
  assert.equal(dueVisitAlerts([order],start+1).length,0);
  assert.equal(dueVisitAlerts([{...order,date:"2026-02-30"},{...order,time:"25:00"},{...order,status:"Cancelada"},{...order,status:"Concluída"},{...order,status:"Rascunho"}],start).length,0);
  assert.notEqual(dueVisitAlerts([{...order,time:"10:30"}],start)[0].key,dueVisitAlerts([order],start)[0].key);
});
