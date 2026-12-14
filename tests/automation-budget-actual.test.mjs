import test from "node:test";
import assert from "node:assert/strict";
import {buildBudgetPlan} from "../lib/automation-budget-plan.ts";
import {budgetActualSnapshot,compareBudgetActual} from "../lib/automation-budget-actual.ts";
const plan=buildBudgetPlan(2026,[{month:"2026-12",category:"Serviços",direction:"Receber",amount:1000},{month:"2026-12",category:"Materiais",direction:"Pagar",amount:300},{month:"2026-12",category:"Viagens",direction:"Pagar",amount:100},{month:"2026-12",category:"Extras",direction:"Pagar",amount:0},{month:"2026-11",category:"Serviços",direction:"Receber",amount:900}]);
const t={id:"T1",transactionType:"Receber",status:"Em aberto",value:1200,settledValue:0,competenceDate:"2026-12-10",category:"Serviços"};
const titles=[t,{...t,id:"T2",transactionType:"Pagar",value:350,category:"Materiais"},{...t,id:"T3",transactionType:"Pagar",value:50,category:"Extras"},{...t,id:"T4",transactionType:"Pagar",value:80,category:"Ferramentas"},{...t,id:"T5",value:100,settledValue:100,status:"Recebida"},{...t,id:"T6",value:100,competenceDate:"2026-11-15"},{...t,id:"T7",status:"Cancelada",value:500}];
const snap=(rows)=>budgetActualSnapshot(rows,"2026-12","2026-12-12");
test("comparação por competência e categoria preserva direção, totais e valores nominais",()=>{
 const before=structuredClone({plan,titles}),r=compareBudgetActual(plan,snap(titles));
 assert.equal(r.plannedReceiveCents,100000);assert.equal(r.plannedPayCents,40000);assert.equal(r.registeredReceiveCents,130000);assert.equal(r.registeredPayCents,48000);
 const sales=r.rows.find(x=>x.category==="Serviços");assert.equal(sales.deltaCents,30000);assert.equal(sales.percent,30);assert.equal(sales.favorable,true);
 const materials=r.rows.find(x=>x.category==="Materiais");assert.equal(materials.deltaCents,5000);assert.equal(materials.favorable,false);
 assert.equal(r.rows.find(x=>x.category==="Extras").percent,null);
 assert.equal(r.rows.find(x=>x.category==="Viagens").registeredCents,null);
 assert.equal(r.rows.find(x=>x.category==="Ferramentas").plannedCents,null);assert.equal(r.unplannedPayCents,8000);
 assert.equal(r.matchedCount,3);assert.equal(r.noTitleCount,1);assert.equal(r.unplannedCount,1);assert.equal(r.closed,false);assert.equal(r.persisted,false);assert.deepEqual({plan,titles},before);
});
test("base inconsistente ou truncada bloqueia desvios",()=>{
 for(const extra of [{...t,id:"T8",competenceDate:""},{...t},{...t,id:"T8",value:-5}]){
  const r=compareBudgetActual(plan,snap([...titles,extra]));assert.equal(r.coverage,false);assert.ok(r.rows.every(x=>x.deltaCents===null&&x.favorable===null));
 }
 const many=Array.from({length:101},(_,i)=>({...t,id:"X"+i,category:"C"+i}));
 const r=compareBudgetActual(plan,snap(many));assert.equal(r.coverage,false);assert.equal(r.registeredReceiveCents,12120000);
});
test("ausência de título não vira zero, categoria exata e direção não são inferidas",()=>{
 const r=compareBudgetActual(plan,snap([{...t,category:"serviços",transactionType:"Pagar"}]));
 assert.equal(r.rows.find(x=>x.category==="Serviços").deltaCents,null);assert.equal(r.rows.find(x=>x.category==="serviços").status,"unplanned");
 assert.equal(compareBudgetActual(plan,snap([])).matchedCount,0);
 assert.throws(()=>budgetActualSnapshot(titles,"2027-01","2026-12-12"));
 assert.throws(()=>compareBudgetActual(plan,{...snap(titles),month:"2027-01"}));
 assert.throws(()=>compareBudgetActual(plan,{...snap(titles),total:{...snap(titles).total,receiveCents:1}}));
});
