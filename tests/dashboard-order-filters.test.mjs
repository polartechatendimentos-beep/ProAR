import test from "node:test";
import assert from "node:assert/strict";
import {agendaToday} from "../lib/agenda-calendar.ts";
import {dashboardOrderPeriodStart,matchesDashboardOrderScope,matchesServiceOrderFilter,serviceOrderStage} from "../lib/dashboard-order-filters.ts";
import {filterFieldOrders} from "../lib/mobile-order-display.ts";

const today="2026-12-01";
const make=(id,status,date,tech="A",more={})=>({id,status,date,tech,equipmentIds:[],...more});
const orders=[
  make("old","Programada","2026-11-01"),
  make("active","Em rota","2026-12-01"),
  make("done","Finalizada","2026-12-01"),
  make("past-done","Encerrada","2026-11-30"),
  make("past-billed","Faturada","2026-11-30"),
  make("past-cancelled","Cancelada","2026-11-30"),
  make("other-tech","Programada","2026-11-30","B"),
  make("bad-date","Programada","2026-10-99"),
  make("today","Programada","2026-12-01"),
  make("future","Programada","2026-12-02"),
  make("no-date","Programada",""),
];
const scope={today,since:today,technician:"A",status:"Todos"};
const scoped=(filters,extra={})=>orders.filter(order=>matchesDashboardOrderScope(order,{...scope,...extra,filters})).map(order=>order.id);
test("Atrasadas ignora o período, mantém filtros do painel e só inclui OS abertas com data válida anterior a hoje",()=>{
  assert.deepEqual(scoped("Atrasadas"),["old"]);
  assert.deepEqual(scoped("Atrasadas",{technician:"Todos"}),["old","other-tech"]);
  assert.deepEqual(scoped("Atrasadas",{status:"Finalizada"}),[]);
  assert.deepEqual(orders.filter(order=>matchesServiceOrderFilter(order,"Atrasadas",today)).map(order=>order.id),["old","other-tech"]);
});
test("demais cartões aplicam data programada e usam as mesmas etapas da lista",()=>{
  assert.deepEqual(scoped("Em aberto"),["active","today"]);
  assert.deepEqual(scoped("Em andamento"),["active"]);
  assert.deepEqual(scoped("Concluídas"),["done"]);
  assert.equal(serviceOrderStage(make("start","Programada",today,"A",{checkInAt:"1"})),"Em andamento");
  assert.equal(serviceOrderStage(make("cancelled","Cancelada",today,"A",{checkInAt:"1"})),"Canceladas");
});
test("períodos usam o calendário de São Paulo inclusive na virada de mês",()=>{
  const day=agendaToday(new Date("2026-12-01T02:59:00Z"));
  assert.equal(day,"2026-11-30");
  assert.equal(dashboardOrderPeriodStart(day,"Este mês"),"2026-11-01");
  assert.equal(dashboardOrderPeriodStart(day,"Semana"),"2026-11-30");
  assert.equal(dashboardOrderPeriodStart(today,"Semana"),"2026-11-30");
});
test("filtro de atraso da versão de campo rejeita datas inválidas",()=>{
  assert.deepEqual(filterFieldOrders([orders[0],orders[3],orders[5],orders[7],orders[8]],"","overdue",today).map(order=>order.id),["old"]);
});
