import test from "node:test";
import assert from "node:assert/strict";
import {profitabilityProjection} from "../lib/automation-profitability-projection.ts";
const scenarios=[{kind:"pessimistic",monthlyRevenue:80000,monthlyFixed:60000,variablePercent:35},{kind:"base",monthlyRevenue:100000,monthlyFixed:60000,variablePercent:30},{kind:"optimistic",monthlyRevenue:130000,monthlyFixed:60000,variablePercent:25}];
test("consolida três hipóteses e calcula faturamento necessário para meta",()=>{
 const before=structuredClone(scenarios),r=profitabilityProjection(scenarios,12,20000);
 assert.equal(r.rows[0].period.resultCents,-9600000);assert.equal(r.rows[1].period.resultCents,12000000);assert.equal(r.rows[2].period.resultCents,45000000);
 assert.equal(r.rows[1].monthlyTargetRevenueCents,11428572);assert.equal(r.rows[1].period.targetGapCents,12000000);assert.equal(r.rows[2].targetMet,true);assert.equal(r.ordered,true);assert.equal(r.persisted,false);assert.deepEqual(scenarios,before);
});
test("margem negativa, receita zero e cenário fora da ordem são informados",()=>{
 const r=profitabilityProjection([{...scenarios[0],monthlyRevenue:0},{...scenarios[1],variablePercent:120},scenarios[2]],1,0);
 assert.equal(r.rows[0].operatingMarginPercent,null);assert.equal(r.rows[1].monthlyTargetRevenueCents,null);assert.equal(r.ordered,false);
});
test("rejeita horizonte, metas e cenários inválidos",()=>{
 for(const n of [0,13,1.5])assert.throws(()=>profitabilityProjection(scenarios,n,0));
 assert.throws(()=>profitabilityProjection(scenarios,12,-1));
 assert.throws(()=>profitabilityProjection([scenarios[0],scenarios[0],scenarios[2]],12,0));
 assert.throws(()=>profitabilityProjection([{...scenarios[0],variablePercent:1.001},scenarios[1],scenarios[2]],12,0));
});
test("mantém arredondamento conservador por competência mensal",()=>{
 const rows=scenarios.map(s=>({...s,monthlyRevenue:0.01,monthlyFixed:0,variablePercent:33.33}));
 const r=profitabilityProjection(rows,12,0);
 assert.equal(r.rows[0].period.variableCents,12);assert.equal(r.rows[0].period.resultCents,0);
});
