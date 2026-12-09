import test from "node:test";
import assert from "node:assert/strict";
import { RESERVA_MATERIAL_PLANNING as initial, calculateWorkMaterials, materialPlanHistory, materialPurchases, parseWorkMaterialPlan, sameMaterialPlan } from "../lib/work-material-plan.ts";

test("cálculo de materiais mantém R$ 62.142,47 no planejamento inicial",()=>{
  assert.equal(Math.round(calculateWorkMaterials(initial).total*100),6_214_247);
});
test("compras descontam estoque antes do que está a receber, na mesma unidade",()=>{
  const plan={...initial,materialCoverage:{pp:{stock:300,incoming:200}, exhaust:{stock:100,incoming:24}}};
  const rows=materialPurchases(plan);
  const pp=rows.find(row=>row.key==="pp"),exhaust=rows.find(row=>row.key==="exhaust");
  assert.deepEqual([pp.required,pp.stock,pp.incoming,pp.buy,pp.estimated,pp.unit],[1155,300,200,655,4912.5,"m"]);
  assert.deepEqual([exhaust.stock,exhaust.incoming,exhaust.buy],[42,0,0]);
  assert.equal(rows.find(row=>row.key==="copperQuarter").unit,"kg");
});
test("histórico mostra os valores anteriores e o impacto no total",()=>{
  const changed={...initial,copperKgPrice:135,materialCoverage:{pp:{stock:20,incoming:0}}};
  const entry=materialPlanHistory(initial,changed,"operador","2026-12-09T23:00:00Z");
  assert.equal(entry.author,"operador");
  assert.equal(entry.beforeTotal,62142.47);
  assert.ok(entry.afterTotal>entry.beforeTotal);
  assert.deepEqual(entry.changes[0],{label:"Cobre (R$/kg)",before:129,after:135});
  assert.deepEqual(entry.changes[1],{label:"Cabo PP · estoque reservado",before:0,after:20});
});
test("comparação é estável e valores ilegais não passam",()=>{
  const reordered=Object.fromEntries(Object.entries(initial).reverse());
  assert.ok(sameMaterialPlan(initial,reordered));
  assert.ok(sameMaterialPlan(initial,{...initial,materialCoverage:{pp:{stock:0,incoming:0}}}));
  assert.equal(parseWorkMaterialPlan({...initial,copperKgPrice:-1}),null);
  assert.equal(parseWorkMaterialPlan({...initial,materialCoverage:{pp:{stock:0,incoming:Infinity}}}),null);
  assert.equal(parseWorkMaterialPlan({...initial,environments:[initial.environments[0],initial.environments[0]]}),null);
});
