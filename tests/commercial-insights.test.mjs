import test from "node:test";
import assert from "node:assert/strict";
import {commercialInsights} from "../lib/commercial-insights.ts";
const today="2026-12-10",q=(id,extra={})=>({id,customerId:"c",status:"Enviado",endDate:"2026-12-15",value:100,seller:"Ana",...extra}),run=(quotes,sales=[],orders=[])=>commercialInsights(quotes,sales,orders,today);
test("prioridades distinguem validade vencida, próxima e aprovação",()=>{const r=run([q("a",{endDate:"2026-12-09"}),q("b",{endDate:"2026-12-13"}),q("c",{status:"Aprovado"}),q("d",{endDate:"2026-02-30",value:undefined}),q("e",{approvalRequired:true,approvalStatus:"Pendente"})]);assert.equal(r.open,5);assert.equal(r.expired,1);assert.equal(r.dueSoon,1);assert.equal(r.approvedPending,1);assert.equal(r.missingDate,1);assert.equal(r.unpriced,1);assert.equal(r.openCents,40000);assert.equal(r.priorities.find(x=>x.id==="e").rank,1);});
test("conversão exige vínculo único e mesmo cliente, conta uma vez com OS e venda",()=>{const r=run([q("a"),q("b",{status:"Convertido em OS"}),q("c"),q("d")],[{id:"v",sourceBudgetId:"a",customerId:"c",status:"Pedido confirmado"},{id:"w",sourceBudgetId:"c",customerId:"outro",status:"Pedido confirmado"},{id:"x",sourceBudgetId:"d",customerId:"c",status:"Cancelado"}],[{id:"o",sourceBudgetId:"a",customerId:"c",status:"Aberta"}]);assert.equal(r.converted,1);assert.equal(r.review,2);assert.equal(r.open,1);});
test("não mistura rascunhos, perdidos, duplicados e status desconhecidos",()=>{const r=run([q("a",{status:"Em elaboração"}),q("b",{status:"Perdido"}),q("c",{status:"?"}),q("d"),q("d")]);assert.equal(r.drafts,1);assert.equal(r.closed,1);assert.equal(r.review,1);assert.equal(r.excluded,2);assert.equal(r.open,0);});
test("agrupa vendedor cadastrado sem afirmar identidade ou meta",()=>{const r=run([q("a"),q("b",{seller:""}),q("c",{seller:"Ana",value:undefined})]);assert.equal(r.sellers.find(x=>x.seller==="Ana").open,2);assert.equal(r.sellers.find(x=>x.seller==="Ana").unpriced,1);assert.equal(r.sellers.find(x=>x.seller==="Não informado").open,1);});
test("situações desconhecidas ou não confirmadas não viram conversão",()=>{
 const state=run([q("a"),q("b")],[{id:"v",sourceBudgetId:"a",customerId:"c",status:"Pendente"}],[{id:"o",sourceBudgetId:"b",customerId:"c",status:"?"}]);
 assert.equal(state.converted,0);
 assert.equal(state.review,2);
});
