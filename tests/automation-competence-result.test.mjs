import test from "node:test";
import assert from "node:assert/strict";
import {previewCompetenceResult} from "../lib/automation-competence-result.ts";
const t={id:"F1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,competenceDate:"2026-11-15",dueDate:"2027-01-01",category:"Manutenção",originKey:"os:1"};
const from="2026-11-01",to="2026-12-31";
test("competência considera valor nominal sem duplicar baixas e agrupa categorias e meses",()=>{
 const rows=[t,{...t,id:"F2",originKey:"os:2",status:"Recebida",settledValue:100},{...t,id:"F3",originKey:"os:3",status:"Recebida parcialmente",settledValue:20,competenceDate:"2026-12-01"},{...t,id:"P1",originKey:"purchase:1",transactionType:"Pagar",value:40,category:"Materiais"},{...t,id:"P2",originKey:"purchase:2",transactionType:"Pagar",value:10,category:undefined},{...t,id:"F4",originKey:"os:4",status:"Cancelada"},{...t,id:"F5",originKey:"os:5",competenceDate:"2027-01-01"}];
 const before=structuredClone(rows),r=previewCompetenceResult(rows,from,to);
 assert.equal(r.total.receiveCents,30000);assert.equal(r.total.payCents,5000);assert.equal(r.total.netCents,25000);assert.equal(r.months.length,2);
 assert.equal(r.cancelled,1);assert.equal(r.outside,1);assert.equal(r.uncategorized,1);assert.equal(r.complete,true);
 assert.equal(r.categories.reduce((n,g)=>n+g.netCents,0),r.total.netCents);
 assert.equal(r.accountingDre,false);assert.equal(r.persisted,false);assert.deepEqual(rows,before);
});
test("duplicidades, competência ausente e estados inconsistentes são sinalizados",()=>{
 const rows=[t,{...t,id:"F2"},{...t,id:"F3",originKey:"os:3",competenceDate:undefined},{...t,id:"F4",originKey:"os:4",status:"Recebida",settledValue:0},{...t,id:"F5",originKey:"os:5",value:10.001},{...t,id:"F6",originKey:"os:6",transactionType:undefined},{...t,id:"F7",originKey:"os:7",competenceDate:"2026-02-30"}];
 const r=previewCompetenceResult(rows,from,to);assert.equal(r.excluded,5);assert.equal(r.undated,2);assert.equal(r.complete,false);assert.equal(r.total.netCents,0);
 assert.throws(()=>previewCompetenceResult([],to,from));assert.throws(()=>previewCompetenceResult([],"2025-01-01",to));
});
test("categorias acima do limite conservam totais",()=>{
 const r=previewCompetenceResult(Array.from({length:101},(_,i)=>({...t,id:"F"+i,originKey:"os:"+i,category:"CAT"+i})),from,to);
 assert.equal(r.categoryCount,101);assert.equal(r.categories.length,100);
 assert.equal(r.categories.reduce((n,g)=>n+g.receiveCents,0)+r.otherCategories.receiveCents,r.total.receiveCents);
});
