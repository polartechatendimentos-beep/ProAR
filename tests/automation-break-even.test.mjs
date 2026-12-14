import test from "node:test";
import assert from "node:assert/strict";
import {breakEvenScenario,manualBreakEven,classifiedBreakEven} from "../lib/automation-break-even.ts";
test("equilíbrio, margem de segurança e faturamento adicional",()=>{
 const r=manualBreakEven(60000,100000,30);
 assert.equal(r.breakEvenCents,8571429);assert.equal(r.variableCents,3000000);assert.equal(r.contributionCents,7000000);assert.equal(r.contributionPercent,70);assert.equal(r.operatingResultCents,1000000);assert.equal(r.safetyCents,1428571);assert.equal(r.additionalRevenueCents,0);
 const loss=manualBreakEven(60000,70000,30);assert.equal(loss.additionalRevenueCents,1571429);assert.equal(loss.operatingResultCents,-1100000);assert.ok(loss.safetyPercent<0);assert.equal(r.persisted,false);
});
test("arredondamento conservador garante que a meta cubra o custo fixo",()=>{
 const input={fixedCents:100,expectedRevenueCents:0,variableNumerator:1,variableDenominator:3};
 const r=breakEvenScenario(input);assert.equal(r.breakEvenCents,150);
 assert.equal(breakEvenScenario({...input,expectedRevenueCents:r.breakEvenCents}).operatingResultCents,0);
 assert.ok(breakEvenScenario({...input,expectedRevenueCents:r.breakEvenCents-1}).operatingResultCents<0);
 const fractional=breakEvenScenario({fixedCents:1,expectedRevenueCents:0,variableNumerator:1,variableDenominator:3});assert.equal(fractional.breakEvenCents,2);
});
test("sem margem positiva não inventa ponto de equilíbrio; zeros explícitos são aceitos",()=>{
 for(const rate of [100,120]){const r=manualBreakEven(100,200,rate);assert.equal(r.viable,false);assert.equal(r.breakEvenCents,null);assert.equal(r.safetyPercent,null);}
 const zero=manualBreakEven(0,0,0);assert.equal(zero.breakEvenCents,0);assert.equal(zero.safetyPercent,null);
});
test("DRE classificada usa receita bruta, deduções e custos variáveis",()=>{
 const r=classifiedBreakEven(100000,10000,20000,60000);
 assert.equal(r.variableCents,30000);assert.equal(r.contributionCents,70000);assert.equal(r.operatingResultCents,10000);assert.equal(r.breakEvenCents,85715);
 assert.throws(()=>classifiedBreakEven(0,0,0,100));
});
test("rejeita valores inválidos e resultados fora do limite seguro",()=>{
 for(const args of [[-1,100,30],[100,Infinity,30],[100,100,30.001],[100,100,-1],[100,100,1001]])assert.throws(()=>manualBreakEven(...args));
 assert.throws(()=>breakEvenScenario({fixedCents:100,expectedRevenueCents:100,variableNumerator:1,variableDenominator:0}));
 assert.throws(()=>breakEvenScenario({fixedCents:1000000000000000,expectedRevenueCents:1,variableNumerator:999999,variableDenominator:1000000}));
});
