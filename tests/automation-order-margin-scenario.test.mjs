import test from "node:test";
import assert from "node:assert/strict";
import {orderMarginEvidence,orderMarginScenario} from "../lib/automation-order-margin-scenario.ts";
const orders=[{id:"OS1",status:"Concluída"},{id:"OS2"}],products=[{id:"P1",cost:100}],moves=[{id:"CONSUMPTION-1",serviceOrderId:"OS1",productId:"P1",quantity:-2,kind:"Saída",unitCostReferenceCents:8000,costReferenceSource:"catalog_at_withdrawal"}];
const title={id:"T1",originKey:"os:1",serviceOrderId:"OS1",transactionType:"Receber",status:"Em aberto",value:1000,settledValue:0,competenceDate:"2026-12-11"};
test("snapshot conserva valores nominais e referências sem somar contas a pagar",()=>{
 const titles=[title,{...title,id:"T2",originKey:"pay:1",transactionType:"Pagar",value:150},{...title,id:"T3",originKey:"os:2",serviceOrderId:"OS2"}];
 const before=structuredClone({orders,products,moves,titles}),r=orderMarginEvidence(orders,products,moves,titles,"OS1");
 assert.equal(r.revenueCents,100000);assert.equal(r.payableCents,15000);assert.equal(r.materialCurrentCents,20000);assert.equal(r.materialReferenceCents,16000);assert.equal(r.simulationAllowed,true);assert.equal(r.profitValidated,false);assert.deepEqual({orders,products,moves,titles},before);
});
test("receita ausente, duplicidade global, competência inválida e cancelamento impedem cenário",()=>{
 for(const rows of [[],[title,{...title,serviceOrderId:"OS2"}],[{...title,competenceDate:"2026-02-30"}],[{...title,status:"Cancelada"}],[{...title,settledValue:2000}]]){
  assert.equal(orderMarginEvidence(orders,products,moves,rows,"OS1").simulationAllowed,false);
 }
 assert.equal(orderMarginEvidence([{id:"OS1",status:"Cancelada"}],products,moves,[title],"OS1").simulationAllowed,false);
});
test("margem de contribuição separa rateio fixo e preserva resultado negativo",()=>{
 const r=orderMarginScenario({revenueCents:100000,materials:200,labor:250,travel:50,otherVariable:100,overhead:200});
 assert.equal(r.variableCents,60000);assert.equal(r.contributionCents,40000);assert.equal(r.contributionPercent,40);assert.equal(r.afterOverheadCents,20000);assert.equal(r.afterOverheadPercent,20);assert.equal(r.persisted,false);
 const loss=orderMarginScenario({revenueCents:10000,materials:200,labor:0,travel:0,otherVariable:0,overhead:30});
 assert.equal(loss.contributionCents,-10000);assert.equal(loss.afterOverheadCents,-13000);
 assert.throws(()=>orderMarginScenario({revenueCents:0,materials:0,labor:0,travel:0,otherVariable:0,overhead:0}));
 assert.throws(()=>orderMarginScenario({revenueCents:100,materials:-1,labor:0,travel:0,otherVariable:0,overhead:0}));
});
