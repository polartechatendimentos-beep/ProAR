import test from "node:test";
import assert from "node:assert/strict";
import { buildOverduePanel, financialDueCounts, financialPortfolioTotals, isPayableTitle, rescheduleError } from "../lib/overdue-panel.ts";

const now = new Date("2026-12-17T15:00:00Z");
const orders = [
  { id: "OS-1", status: "Programada", date: "2026-12-10", client: "A", service: "Limpeza", tech: "Ana" },
  { id: "OS-2", status: "Em andamento", date: "2026-12-16", client: "B", service: "Carga de gás", tech: "Bia" },
  { id: "OS-3", status: "Concluída", date: "2026-12-01", client: "C", service: "x", tech: "Ana" },
  { id: "OS-4", status: "Cancelada", date: "2026-12-01", client: "D", service: "x", tech: "Ana" },
  { id: "OS-5", status: "Programada", date: "2026-12-17", client: "E", service: "x", tech: "Ana" },
  { id: "OS-6", status: "Aguardando peça", date: "2026-12-01", client: "F", service: "x", tech: "Ana" },
];
const finance = [
  { id: "F1", name: "Venda 1", transactionType: "Receber", status: "Em aberto", value: 500, settledValue: 0, dueDate: "2026-12-01", client: "A" },
  { id: "F2", name: "Venda 2", transactionType: "Receber", status: "Recebida parcialmente", value: 300, settledValue: 100.1, dueDate: "2026-12-15", client: "B" },
  { id: "F3", name: "Fornecedor", transactionType: "Pagar", status: "Em aberto", value: 80, dueDate: "2026-12-16" },
  { id: "F4", name: "Paga", transactionType: "Pagar", status: "Paga", value: 80, settledValue: 80, dueDate: "2026-12-01" },
  { id: "F5", name: "Cancelado", transactionType: "Receber", status: "Cancelado", value: 80, dueDate: "2026-12-01" },
  { id: "F6", name: "Vence hoje", transactionType: "Receber", status: "Em aberto", value: 80, dueDate: "2026-12-17" },
  { id: "F7", name: "Data BR", transactionType: "Receber", status: "Em aberto", value: 20, date: "10/12/2026" },
];

test("lists only open OS with a past date, most late first", () => {
  const panel = buildOverduePanel(orders, {}, now);
  assert.equal(panel.today, "2026-12-17");
  assert.deepEqual(panel.orders.map(o => [o.id, o.daysLate]), [["OS-1", 7], ["OS-2", 1]]);
});

test("lists unpaid titles past due with balance and splits receivable and payable", () => {
  const panel = buildOverduePanel([], { Financeiro: finance }, now);
  assert.deepEqual(panel.titles.map(t => t.id), ["F1", "F7", "F2", "F3"]);
  assert.equal(panel.titles.find(t => t.id === "F2").balance, 199.9);
  assert.equal(panel.totals.receivable, 719.9);
  assert.equal(panel.totals.payable, 80);
  assert.equal(panel.totals.titles, 4);
});

test("reschedule only accepts today or a later valid date", () => {
  assert.equal(rescheduleError("2026-12-17", "2026-12-17"), "");
  assert.equal(rescheduleError("2026-12-20", "2026-12-17"), "");
  assert.match(rescheduleError("2026-12-16", "2026-12-17"), /hoje ou uma data futura/);
  assert.match(rescheduleError("2026-02-30", "2026-12-17"), /data válida/);
});

test("dashboard counts and overdue panel share the same partial-settlement logic and due dates",()=>{
 const extra=[{id:"F8",name:"Compra de fornecedor",transactionType:"Receber",value:100,settledValue:50,status:"Recebida parcialmente",dueDate:"2026-12-17"},
 {id:"F9",status:"Paga parcialmente",value:984.70,settledValue:500,dueDate:"2026-12-01",transactionType:"Pagar"},
 {id:"F10",status:"Em aberto",value:100,dueDate:"2026-02-30"},
 {id:"F11",status:"Paga",value:100,dueDate:"2026-12-01"}];
 const records=[...finance,...extra],panel=buildOverduePanel([],{Financeiro:records},now);
 const counts=financialDueCounts(records,panel.today);
 assert.equal(counts.overdue,panel.totals.titles);
 assert.equal(counts.overdue,5);assert.equal(counts.today,2);
 assert.equal(isPayableTitle(extra[0]),false);
});

test("dashboard and finance share whole portfolio including old and future partially settled titles",()=>{
 const records=[{id:"old",transactionType:"Receber",date:"2026-10-15",value:1349.97},{id:"p1",transactionType:"Pagar",date:"2026-06-01",value:984.70,settledValue:500},{id:"p2",transactionType:"Pagar",date:"2026-06-29",value:984.40},{id:"p3",transactionType:"Pagar",date:"2026-07-27",value:984.40},{id:"cancel",transactionType:"Receber",status:"Cancelado",value:1000}];
 assert.deepEqual(financialPortfolioTotals(records),{receivable:1349.97,payable:2453.50,predicted:-1103.53,count:4});
 assert.deepEqual(financialPortfolioTotals([]),{receivable:0,payable:0,predicted:0,count:0});
});
