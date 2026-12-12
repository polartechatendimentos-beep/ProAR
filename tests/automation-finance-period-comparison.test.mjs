import test from "node:test";
import assert from "node:assert/strict";
import {comparisonPeriods,financePeriodComparison} from "../lib/automation-finance-period-comparison.ts";
const title={id:"T1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,competenceDate:"2026-12-01",category:"Serviços"};
test("limites de mês, ano anterior, bissexto e virada de ano",()=>{
 const jan=comparisonPeriods("month","2026-01");
 assert.equal(jan.previous.from,"2025-12-01");assert.equal(jan.previous.to,"2025-12-31");assert.equal(jan.yearAgo.from,"2025-01-01");
 const feb=comparisonPeriods("month","2024-02");assert.equal(feb.current.to,"2024-02-29");assert.equal(feb.yearAgo.to,"2023-02-28");
 const year=comparisonPeriods("year","2024");assert.equal(year.current.from,"2024-01-01");assert.equal(year.current.to,"2024-12-31");assert.equal(year.yearAgo,null);
 assert.equal(comparisonPeriods("month","2001-01").previous.from,"2000-12-01");
 for(const p of ["2000-01","2026-13","2026-1","2100-01",""])assert.throws(()=>comparisonPeriods("month",p));
});
test("compara totais nominais, sem contar baixa novamente nem alterar dados",()=>{
 const rows=[title,{...title,id:"T2",value:50,settledValue:50,status:"Recebida"},{...title,id:"T3",value:100,competenceDate:"2026-11-10"},{...title,id:"T4",value:75,competenceDate:"2025-12-10"},{...title,id:"T5",transactionType:"Pagar",value:20},{...title,id:"T6",transactionType:"Pagar",value:10,competenceDate:"2026-11-11"}];
 const before=structuredClone(rows),r=financePeriodComparison(rows,"month","2026-12","2026-12-12");
 assert.equal(r.current.total.receiveCents,15000);assert.equal(r.current.total.payCents,2000);
 assert.equal(r.previousChange.receive.deltaCents,5000);assert.equal(r.previousChange.receive.percent,50);
 assert.equal(r.previousChange.pay.percent,100);assert.equal(r.previousChange.netDeltaCents,4000);
 assert.equal(r.yearAgoChange.receive.percent,100);assert.equal(r.yearAgoChange.pay.percent,null);
 assert.equal(r.current.closed,false);assert.equal(r.previous.closed,true);assert.equal(r.persisted,false);assert.deepEqual(rows,before);
});
test("comparativo anual inclui anos completos e sinaliza ausência de base",()=>{
 const r=financePeriodComparison([title,{...title,id:"T2",competenceDate:"2025-01-01",value:50}],"year","2026","2026-12-12");
 assert.equal(r.previousChange.receive.percent,100);assert.equal(r.yearAgoChange,null);
 const missing=financePeriodComparison([title],"month","2026-12","2026-12-12");
 assert.equal(missing.previous.eligibleCount,0);assert.equal(missing.previousChange.valid,false);assert.equal(missing.previousChange.receive.deltaCents,null);
});
test("bloqueia variação com competência inválida, duplicidade ou período futuro",()=>{
 const previous={...title,id:"T2",competenceDate:"2026-11-01"};
 for(const bad of [{...title,id:"T3",competenceDate:"2026-02-30"},{...title,competenceDate:"2026-11-01"},{...title,id:"T3",value:-1}]){
  assert.equal(financePeriodComparison([title,previous,bad],"month","2026-12","2026-12-12").previousChange.valid,false);
 }
 assert.throws(()=>financePeriodComparison([title],"month","2027-01","2026-12-12"));
});
