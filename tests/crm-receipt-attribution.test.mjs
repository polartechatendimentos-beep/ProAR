import {test} from "node:test";
import assert from "node:assert/strict";
import {crmReceiptAttribution} from "../lib/crm-receipt-attribution.ts";
const now=new Date("2027-01-01T15:00:00Z"),today="2027-01-01";
const q={id:"Q1",customerId:"C1",crmLeadKey:"a".repeat(64),crmContactKey:"b".repeat(64),crmSourceEventId:"evt",crmAcquisitionSource:"Instagram"};
const order={id:"OS1",sourceBudgetId:"Q1",customerId:"C1",status:"Concluída",total:700,crmAcquisitionSource:"Instagram"};
const entry={id:"1",value:250,principal:250,accountId:"CASH",paymentDate:today};
const title={id:"F1",serviceOrderId:order.id,customerId:"C1",transactionType:"Receber",value:700,settledValue:250,status:"Recebida parcialmente",valueSyncSource:"Valor acordado na OS",settlementHistory:[entry]};
const movement={id:"SET-F1-1",titleId:"F1",settlementId:"1",kind:"Baixa",signedValue:250,accountId:"CASH",paymentDate:today};
const state=(orders=[order],titles=[title],ledger=[movement],sales=[],quotes=[q],extras={})=>({customers:[{id:"C1"}],serviceOrders:orders,moduleRecords:{Orçamentos:quotes,Vendas:sales,Financeiro:titles,"Razão financeiro":ledger,...extras}});
const summarize=(s=state())=>crmReceiptAttribution(s,now);
test("atribuição de caixa CRM usa baixa e razão comprovados, não o orçamento nem valor da OS; custos independentes",()=>{
 const r=summarize(),g=r.rows.find(x=>x.source==="Instagram");
 assert.equal(r.complete,true);assert.equal(g.receivedCents,25000);assert.equal(g.receiptEvents,1);assert.equal(g.costCents,null);
 const open= summarize(state([order],[{...title,status:"Em aberto",settledValue:0,settlementHistory:[]}],[]));
 assert.equal(open.rows[0].receivedCents,null);assert.equal(open.complete,true);
 const bad=summarize(state([order],[title],[]));assert.equal(bad.complete,false);assert.equal(bad.rows[0].receivedCents,null);
 const cost={id:"CAC-operation1",period:"2027-01",source:"Instagram",amountCents:1000,evidence:"Extrato de campanha conferido",reference:"extrato",reason:"Conferência anual mensal",supersedes:null,version:1,recordedBy:"gestor",recordedAt:now.toISOString(),operationId:"operation1"};
 const withCost=summarize(state([order],[title],[movement],[],[q],{"Custos gerenciais de aquisição":[cost]}));assert.equal(withCost.rows[0].costCents,1000);
 assert.equal(summarize({...state(),moduleRecords:{Orçamentos:[q]}}).available,false);
});
test("origens divergentes, cliente trocado, título duplicado e conversões duplas nunca entram no caixa do canal",()=>{
 for(const s of [
  state([{...order,crmAcquisitionSource:"Site"}]),
  state([order],[{...title,customerId:"C2"}]),
  state([order],[title,{...title}]),
  state([order],[title],[movement],[{id:"V1",sourceBudgetId:q.id,customerId:q.customerId,crmAcquisitionSource:"Instagram"}]),
  state([{...order,fieldBilling:{mode:"review"}}]),
  state([order],[{...title,valueSyncSource:"Catálogo — conferir"}]),
  state([order],[title],[movement,{...movement,id:"EXTRA"}]),
  state([order],[{...title,saleId:"V1"}]),
 ]){const r=summarize(s);assert.equal(r.complete,false);assert.ok(r.rows.every(row=>row.receivedCents===null));}
});
test("estorno no mês de baixa anterior sai negativo e venda com parcelas comprovadas não duplica",()=>{
 const reversed={...title,status:"Em aberto",settledValue:0,settlementHistory:[{...entry,paymentDate:"2026-12-30"}],reversalHistory:[{id:"R",settlementId:"1",createdAt:"2027-01-01T10:00:00Z"}]};
 const reverse={id:"REV-F1-R",kind:"Estorno",titleId:"F1",accountId:"CASH",signedValue:-250,reversesMovementId:movement.id,createdAt:"2027-01-01T10:00:00Z"};
 assert.equal(summarize(state([order],[reversed],[{...movement,paymentDate:"2026-12-30"},reverse])).rows[0].receivedCents,-25000);
 const sale={...order,id:"V1",status:"Pedido confirmado",value:700},saleTitle={...title,serviceOrderId:undefined,saleId:"V1",sourceType:"PDV a prazo"};
 assert.equal(summarize(state([],[saleTitle],[movement],[sale])).rows[0].receivedCents,25000);
});
