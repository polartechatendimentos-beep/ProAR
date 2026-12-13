import test from "node:test";
import assert from "node:assert/strict";
import {budgetDeviationAlerts} from "../lib/automation-budget-deviation-alerts.ts";
import {buildBudgetPlan} from "../lib/automation-budget-plan.ts";
import {budgetActualSnapshot,compareBudgetActual} from "../lib/automation-budget-actual.ts";
const plan=buildBudgetPlan(2026,[{month:"2026-12",category:"Receita",direction:"Receber",amount:1000},{month:"2026-12",category:"Despesa",direction:"Pagar",amount:100},{month:"2026-12",category:"Zero",direction:"Pagar",amount:0},{month:"2026-12",category:"Ausente",direction:"Pagar",amount:10}]);
const t={id:"1",transactionType:"Receber",status:"Em aberto",value:900,competenceDate:"2026-12-01",category:"Receita"};
const result=compareBudgetActual(plan,budgetActualSnapshot([t,{...t,id:"2",transactionType:"Pagar",category:"Despesa",value:120},{...t,id:"3",transactionType:"Pagar",category:"Zero",value:50},{...t,id:"4",transactionType:"Pagar",category:"Extra",value:40}],"2026-12","2026-12-12"));
test("limites inclusivos, zero explícito e despesa não prevista",()=>{
 const r=budgetDeviationAlerts(result,20,10);
 assert.deepEqual(r.alerts.map(a=>a.amountCents),[10000,5000,4000,2000]);
 assert.equal(r.missing,1);assert.equal(r.persisted,false);
 assert.deepEqual(budgetDeviationAlerts(result,40,15).alerts.map(a=>a.amountCents),[5000,4000]);
});
test("bloqueia fonte incompleta e rejeita premissas inválidas",()=>{
 assert.equal(budgetDeviationAlerts({...result,coverage:false},0,0).blocked,true);
 assert.throws(()=>budgetDeviationAlerts(result,-1,10));
 assert.throws(()=>budgetDeviationAlerts(result,0,10.001));
});
