import test from "node:test";
import assert from "node:assert/strict";
import {buildBudgetPlan,readBudgetPlan,summarizeBudget,replicateBudgetDraft} from "../lib/automation-budget-plan.ts";
const rows=[{month:"2027-01",category:"Serviços",direction:"Receber",amount:100000},{month:"2027-01",category:"Despesas operacionais",direction:"Pagar",amount:60000},{month:"2027-02",category:"Serviços",direction:"Receber",amount:110000}];
test("orçamento anual consolida centavos, identifica meses sem planejamento e preserva entradas",()=>{
 const before=structuredClone(rows),p=buildBudgetPlan(2027,rows),r=summarizeBudget(p);
 assert.equal(r.receiveCents,21000000);assert.equal(r.payCents,6000000);assert.equal(r.netCents,15000000);assert.equal(r.plannedMonths,2);assert.equal(r.months.length,12);assert.equal(r.months[2].receiveCount,0);assert.equal(r.persisted,false);assert.deepEqual(rows,before);
 assert.deepEqual(readBudgetPlan(JSON.stringify(p)),p);
});
test("replicação não substitui orçamento de meses posteriores e é idempotente",()=>{
 const before=structuredClone(rows),r=replicateBudgetDraft(rows,2027,"2027-01");
 assert.equal(r.added,21);assert.equal(r.drafts.length,24);assert.equal(r.drafts.find(x=>x.month==="2027-02"&&x.direction==="Receber").amount,110000);assert.deepEqual(rows,before);
 assert.equal(replicateBudgetDraft(r.drafts,2027,"2027-01").added,0);
 assert.equal(summarizeBudget(buildBudgetPlan(2027,r.drafts)).plannedMonths,12);
});
test("zeros explícitos são distintos de meses ausentes",()=>{
 const r=summarizeBudget(buildBudgetPlan(2027,[{...rows[0],amount:0}]));
 assert.equal(r.plannedMonths,1);assert.equal(r.months[0].receiveCount,1);assert.equal(r.months[1].receiveCount,0);
});
test("rejeita duplicidade, ano divergente, valor inválido, arquivo ou versão inválida",()=>{
 for(const patch of [{month:"2028-01"},{month:"2027-13"},{category:" "},{amount:-1},{amount:1.001},{amount:Infinity},{direction:"Outro"}])assert.throws(()=>buildBudgetPlan(2027,[{...rows[0],...patch}]));
 assert.throws(()=>buildBudgetPlan(2027,[rows[0],{...rows[0],category:" Serviços "}]));
 assert.throws(()=>buildBudgetPlan(2027,[]));
 assert.throws(()=>readBudgetPlan("{"));
 assert.throws(()=>readBudgetPlan(JSON.stringify({version:2,year:2027,lines:[]})));
 assert.throws(()=>replicateBudgetDraft(rows,2027,"2027-03"));
});
