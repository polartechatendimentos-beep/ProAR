import test from "node:test";
import assert from "node:assert/strict";
import {portfolioMarginEvidence} from "../lib/automation-portfolio-margin.ts";
const from="2026-12-01",to="2026-12-31",orders=[{id:"O1",certameId:"C1",customerId:"A",pmoc:{hasPmoc:true,identifier:"P1"}},{id:"O2",certameId:"C2",customerId:"B",pmoc:{hasPmoc:true,identifier:"P1"}}],contracts=[{id:"C1"},{id:"C2"}],commitments=[{id:"E1",certameId:"C1"},{id:"E2",certameId:"C2"}];
const t={id:"T1",originKey:"os:1",serviceOrderId:"O1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,competenceDate:"2026-12-10"};
const run=(rows,selection={mode:"contract",contractId:"C1"},o=orders,c=contracts,e=commitments)=>portfolioMarginEvidence(rows,o,c,e,selection,from,to);
test("certame consolida OS e empenho sem contar duas vezes um título com ambos os vínculos",()=>{
 const rows=[{...t,empenhoId:"E1"},{...t,id:"T2",originKey:"empenho:1",serviceOrderId:undefined,empenhoId:"E1",value:200},{...t,id:"T3",originKey:"os:2",serviceOrderId:"O2",value:300},{...t,id:"T4",originKey:"cost:1",transactionType:"Pagar",value:50},{...t,id:"T5",originKey:"old",competenceDate:"2026-11-30"}];
 const before=structuredClone(rows),r=run(rows);
 assert.equal(r.revenueCents,30000);assert.equal(r.payableCents,5000);assert.equal(r.receiveCount,2);assert.equal(r.orderCount,1);assert.equal(r.commitmentCount,1);assert.equal(r.simulationAllowed,true);assert.equal(r.persisted,false);assert.deepEqual(rows,before);
});
test("conflitos, duplicidade e cancelamento bloqueiam atribuição e simulação",()=>{
 for(const patch of [{empenhoId:"E2"},{empenhoId:"missing"},{serviceOrderId:"missing",empenhoId:"E1"}]){
  const r=run([{...t,...patch}]);assert.equal(r.conflicting,1);assert.equal(r.revenueCents,0);assert.equal(r.simulationAllowed,false);
 }
 assert.equal(run([t],[{mode:"contract",contractId:"C1"}][0],[...orders,orders[0]]).conflicting,1);
 assert.equal(run([t,t]).simulationAllowed,false);
 assert.throws(()=>run([t],{mode:"contract",contractId:"C1"},orders,[{id:"C1",status:"Cancelada"}]));
});
test("PMOC usa cliente e identificador declarado, não atribui empenho ou outro cliente",()=>{
 const selection={mode:"pmoc",customerId:"A",identifier:"P1"};
 const r=run([t,{...t,id:"T2",originKey:"os:2",serviceOrderId:"O2"}],selection);
 assert.equal(r.revenueCents,10000);assert.equal(r.orderCount,1);assert.equal(r.simulationAllowed,true);
 assert.equal(run([{...t,empenhoId:"E1"}],selection).simulationAllowed,false);
 assert.equal(run([t],{...selection,identifier:"P2"}).revenueCents,0);
});
