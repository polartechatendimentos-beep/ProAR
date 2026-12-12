import assert from "node:assert/strict";
import {test} from "node:test";
import {pmocAutomationReview} from "../lib/automation-pmoc-review.ts";
const today="2026-12-10";
const plan={id:"p1",customerId:"c1",client:"Fixture",status:"Ativo",periodicity:"Mensal",startsAt:"2026-01-01",lastServiceAt:"2026-10-10",equipmentIds:[]};
const state=(plans,orders=[])=>({moduleRecords:{PMOC:plans},customers:[{id:"c1"}],serviceOrders:orders});
test("uses existing PMOC calendar and excludes inactive or unlinked plans",()=>{
 const report=pmocAutomationReview(state([plan,{...plan,id:"p2",status:"Inativo"},{...plan,id:"p3",customerId:"absent"},{...plan,id:"p4",lastServiceAt:undefined},{...plan,id:"p5",lastServiceAt:"2026-11-10"},{...plan,id:"p6",expiresAt:"2026-12-01"}]),today);
 assert.equal(report.totals.overdue,1);assert.equal(report.totals.inactive,1);assert.equal(report.totals.review,2);assert.equal(report.totals.today,1);assert.equal(report.totals.expired,1);
});
test("does not trust ambiguous linked OS or duplicate plans",()=>{
 const report=pmocAutomationReview(state([plan,plan,{...plan,id:"p2",plannedVisitOrderId:"os1"}],[{id:"os1",customerId:"other",status:"Agendada",date:"2026-12-11"}]),today);
 assert.equal(report.totals.review,2);
});
test("remarcada is not a completed visit",()=>{
 const report=pmocAutomationReview(state([{...plan,plannedVisitOrderId:"os1"}],[{id:"os1",customerId:"c1",status:"Agendada",date:"2026-12-11"}]),today);
 assert.equal(report.totals.rescheduled,1);assert.equal(report.rows[0].lastConfirmed,"2026-10-10");
});
