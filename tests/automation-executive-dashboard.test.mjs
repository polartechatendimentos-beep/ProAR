import test from "node:test";
import assert from "node:assert/strict";
import {managerialDreScenario,executiveSnapshot} from "../lib/automation-executive-dashboard.ts";
test("DRE gerencial separa classes e itens fora do resultado",()=>{
 const groups=[{category:"Serviços",receiveCents:100000,payCents:0},{category:"Impostos vendas",receiveCents:0,payCents:10000},{category:"Materiais",receiveCents:0,payCents:30000},{category:"Administração",receiveCents:0,payCents:20000},{category:"Outros",receiveCents:5000,payCents:2000},{category:"Tributos resultado",receiveCents:0,payCents:3000},{category:"Transferência",receiveCents:90000,payCents:90000}];
 const mapping=[{receive:"operating",pay:""},{receive:"",pay:"deductions"},{receive:"",pay:"variable"},{receive:"",pay:"fixed"},{receive:"other",pay:"financial"},{receive:"",pay:"income_tax"},{receive:"non_result",pay:"non_result"}];
 const before=structuredClone({groups,mapping}),r=managerialDreScenario(groups,mapping);
 assert.equal(r.netRevenue,90000);assert.equal(r.contribution,60000);assert.equal(r.operatingResult,40000);assert.equal(r.preTax,43000);assert.equal(r.result,40000);assert.equal(r.receive.non_result,90000);assert.equal(r.accountingDre,false);assert.equal(r.persisted,false);assert.deepEqual({groups,mapping},before);
 assert.throws(()=>managerialDreScenario(groups,mapping.slice(1)));
 assert.throws(()=>managerialDreScenario(groups,mapping.map((m,i)=>i===0?{...m,receive:""}:m)));
 assert.throws(()=>managerialDreScenario([groups[0],groups[0]],[mapping[0],mapping[0]]));
});
test("resultado negativo não é ocultado; margem indefinida sem receita líquida positiva",()=>{
 const r=managerialDreScenario([{category:null,receiveCents:0,payCents:100}],[{receive:"",pay:"fixed"}]);
 assert.equal(r.result,-100);assert.equal(r.contributionPercent,null);
});
test("painel usa a mesma carteira, sem confundir títulos liquidados com saldo em aberto",()=>{
 const t={id:"T1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,dueDate:"2026-12-01",competenceDate:"2026-12-01",category:"Serviços"};
 const rows=[t,{...t,id:"T2",status:"Recebida",settledValue:100},{...t,id:"T3",transactionType:"Pagar",value:20}];
 const r=executiveSnapshot(rows,"2026-12-12","2026-12-01","2026-12-31");
 assert.equal(r.portfolio.receiveCents,10000);assert.equal(r.portfolio.overdueReceivePercent,100);assert.equal(r.competence.total.receiveCents,20000);assert.equal(r.competence.total.payCents,2000);assert.equal(r.canClassify,true);
 assert.equal(executiveSnapshot([...rows,{...t,id:"T4",competenceDate:""}],"2026-12-12","2026-12-01","2026-12-31").canClassify,false);
});
