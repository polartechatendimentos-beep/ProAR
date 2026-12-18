import assert from "node:assert/strict";
import {test} from "node:test";
import {crmConversionReport} from "../lib/chatdesk-crm-report.ts";
const q=(id,n,extra={})=>({id,customerId:"c",crmLeadKey:String(n).repeat(64),crmContactKey:"a".repeat(64),crmSourceEventId:"m"+n,crmService:"Instalação",value:100,status:"Enviado",...extra});
const order=(id,sourceBudgetId,extra={})=>({id,sourceBudgetId,customerId:"c",status:"Aberta",...extra});
test("counts actual same-customer linked sales or orders, once per quote, not status alone",()=>{
 const state={customers:[{id:"c"}],serviceOrders:[order("os1","q1"),order("os2","q2",{status:"Cancelada"}),order("os3","q3",{customerId:"other"})],moduleRecords:{"Orçamentos":[q("q1",1),q("q2",2,{status:"Convertido em OS"}),q("q3",3),q("q4",4,{value:undefined}),q("q5",5),{id:"unrelated",value:999}],Vendas:[order("v1","q1"),order("v5","q5")]}};
 const s=crmConversionReport(state);assert.equal(s.crmQuotes,5);assert.equal(s.converted,2);assert.equal(s.withBoth,1);assert.equal(s.withOrder,1);assert.equal(s.withSale,2);assert.equal(s.unlinkedConvertedStatus,1);assert.equal(s.ambiguousLinks,1);assert.equal(s.unpriced,1);assert.equal(s.quotedCents,40000);assert.equal(s.convertedQuotedCents,20000);assert.equal(s.conversionRate,.4);
});
test("excludes duplicated leads or quote ids and refuses ambiguous active links",()=>{
 const s=crmConversionReport({customers:[{id:"c"}],serviceOrders:[order("o1","q3"),order("o2","q3")],moduleRecords:{"Orçamentos":[q("q1",1),q("q2",1),q("q3",3),q("q4",4),q("q4",5)]}});
 assert.equal(s.excluded,4);assert.equal(s.crmQuotes,1);assert.equal(s.converted,0);assert.equal(s.ambiguousLinks,1);
});

test("channel analysis attributes only recorded snapshots and counts each valid conversion once",()=>{
 const state={customers:[{id:"c"}],serviceOrders:[order("os1","q1"),order("os2","q2",{status:"Cancelada"})],
  moduleRecords:{"Orçamentos":[q("q1",1,{crmSourceChannel:"Indicação"}),q("q2",2,{crmSourceChannel:"Indicação"}),q("q3",3)],Vendas:[order("v1","q1")]}};
 assert.deepEqual(crmConversionReport(state).bySource,[
  {source:"Indicação",quotes:2,converted:1},
  {source:"Origem não registrada",quotes:1,converted:0},
 ]);
});

test("perdas usam motivo registrado, excluem conversões, vínculos ambíguos e propostas reabertas",()=>{
 const rows=["Preço","Prazo","Falta de retorno",undefined,"Outro","Preço","Prazo"].map((reason,i)=>
   q("q"+i,i+1,{status:i===4?"Enviado":"Recusado",crmLossReason:reason,crmLossComment:"Preço mencionado"}));
 const report=crmConversionReport({customers:[{id:"c"}],serviceOrders:[order("os5","q5"),order("os6","q6",{customerId:"outra"})],moduleRecords:{"Orçamentos":rows}});
 assert.deepEqual(Object.fromEntries(report.byLossReason.map(row=>[row.reason,row.count])),{
   "Preço":1,"Prazo":1,"Falta de retorno":1,"Motivo não registrado":1
 });
});
