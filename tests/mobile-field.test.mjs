import test from "node:test";
import assert from "node:assert/strict";
import { assignedToSession, canSeeAllMobileOrders, mobileFieldOrders, mobileFieldSummary } from "../lib/mobile-field.ts";

const technician = { username:"tiago.viana", displayName:"Tiago Viana", role:"Técnico" };
const manager = { username:"gerente", displayName:"Gerente", role:"Gerência" };
const records = [
  { id:"OS-100", client:"Cliente A", customerId:"private-id", tech:"Tiago Viana", service:"Higienização", date:"2026-10-13", time:"08:00", status:"Em andamento", total:900, privateNote:"sigilo", address:"Rua Exemplo", equipmentIds:["EQ-1"] },
  { id:"OS-101", client:"Cliente B", tech:"João Souza", service:"Manutenção", date:"2026-10-13", time:"09:00", status:"Aberta", total:8000 },
  { id:"OS-102", client:"Cliente C", tech:"Não definido", service:"Manutenção", date:"2026-10-14", time:"10:00", status:"Aberta" },
  { id:"OS-103", client:"Cliente D", tech:"tiago.viana", service:"Reparo", date:"2026-10-13", time:"11:00", status:"Concluída", passwordHash:"must never leak" },
];

test("field technician only sees assigned OS and not unrelated tenants or users", () => {
  const orders = mobileFieldOrders(records, technician);
  assert.deepEqual(orders.map(item=>item.id), ["OS-100"]);
  assert.ok(!JSON.stringify(orders).includes("private-id"));
  assert.ok(!JSON.stringify(orders).includes("sigilo"));
  assert.ok(!JSON.stringify(orders).includes("900"));
  assert.equal(orders[0].billing.registeredAmount,null);
  assert.ok(!JSON.stringify(orders).includes("passwordHash"));
  assert.ok(!JSON.stringify(orders).includes("must never leak"));
});

test("manager can see all OS but only allowlisted fields", () => {
  assert.equal(canSeeAllMobileOrders(manager), true);
  assert.equal(canSeeAllMobileOrders(technician), false);
  const orders = mobileFieldOrders(records, manager);
  assert.equal(orders.length, 4);
  assert.equal(orders[0].billing.registeredAmount,900);
  assert.deepEqual(Object.keys(orders[0]).sort(), [
    "address","appliedMaterials","appliedServices","attendancePaused","billing","checkInAt","client","date","delay","diagnosis","equipmentIds","equipmentLabelAbsent","equipmentLabelAbsentReason","estimatedDurationMinutes","events","evidence","executedService","fieldExceptions","fieldVersion","id","measurements","mobileChecklist","observations","photoCounts","requests","service","status","tech","technicianAssigned","time","unit","warranty",
  ]);
});

test("assignment requires exact normalized match, not substring", () => {
  assert.equal(assignedToSession({ tech:"Tiago Viana" }, technician), true);
  assert.equal(assignedToSession({ tech:"Tíago Viana" }, technician), true);
  assert.equal(assignedToSession({ tech:"Tiago Viana e João" }, technician), false);
  assert.equal(assignedToSession({ tech:"Não definido" }, technician), false);
  assert.equal(assignedToSession({ tech:"" }, technician), false);
});

test("field summary counts current date and distinguishes active, pending and completed", () => {
  const orders = mobileFieldOrders(records, manager);
  assert.deepEqual(mobileFieldSummary(orders,"2026-10-13"), {
    today:2, inProgress:1, pending:2,
  });
});

test("invalid data cannot crash mobile projection", () => {
  assert.deepEqual(mobileFieldOrders(null, technician), []);
  assert.deepEqual(mobileFieldOrders([null, false, "test", {}, {id:"OS-9",tech:"Tiago Viana"}], technician).map(x=>x.id), ["OS-9"]);
});

test("closed and cancelled orders never consume the mobile limit or appear in metrics", () => {
  const statuses = ["Concluída", " CONCLUIDA ", "Finalizada", "Encerrada", "Cancelada", "Cancelado"];
  const closed = statuses.map((status, i) => ({id:"closed-" + i, tech:"Tiago Viana", status, date:"2026-10-13"}));
  const open = {id:"open", tech:"Tiago Viana", status:"Agendada", date:"2026-10-13"};
  assert.deepEqual(mobileFieldOrders([...closed, open], technician, 1).map(x => x.id), ["open"]);
  const projected = [...mobileFieldOrders([open], manager), ...closed];
  assert.deepEqual(mobileFieldSummary(projected, "2026-10-13"), {today:1, inProgress:0, pending:1});
});

test("scheduled, waiting and in-progress orders remain visible", () => {
  const statuses = ["Aberta", "Agendada", "Em andamento", "Aguardando cliente", "Não concluída"];
  const orders = statuses.map((status, i) => ({id:"open-" + i, tech:"Tiago Viana", status}));
  assert.equal(mobileFieldOrders(orders, technician).length, statuses.length);
});


test('admin e proprietário consultam sem técnico, encerradas e mais de 500 OS',()=>{
 const records=Array.from({length:601},(_,i)=>({id:`all-${i}`,tech:i%2?'':'Outro',status:i%3?'Aberta':'Concluída'}));
 for(const role of ['Admin','Administrador','Proprietário','Gerência']){const projected=mobileFieldOrders(records,{username:'gestor',role},1);assert.equal(projected.length,601);assert.ok(projected.some(order=>!order.tech));assert.ok(projected.some(order=>order.status==='Concluída'));}
 assert.equal(mobileFieldOrders(records,{username:'gestor',role:'Técnico'}).length,0);
});

test('projeção indica vínculo sem expor ID privado do funcionário',()=>{
 const [order]=mobileFieldOrders([{id:'assigned-id',employeeId:'private-employee',tech:'',status:'Aberta'}],manager);
 assert.equal(order.technicianAssigned,true);assert.ok(!JSON.stringify(order).includes('private-employee'));
});
