import test from "node:test";import assert from "node:assert/strict";
import {orderBillingReconciliation} from "../lib/order-billing-reconciliation.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
const os={id:"OS-1",client:"Cliente",service:"Instalação",status:"Concluída",date:"2026-12-24",total:500};
const title={id:"FIN-OS-OS-1",serviceOrderId:"OS-1",transactionType:"Receber",status:"Em aberto",value:500};
const issued={...os,nfseStatus:"Autorizada",nfseNumber:"123",nfseValue:500};
const review=(order=os,modules={})=>orderBillingReconciliation([order],modules).rows[0];
test("reconciliation separates missing financial title, fiscal review and documented link without inferring payment",()=>{
 assert.equal(review(issued).state,"finance");assert.equal(review(os,{Financeiro:[title]}).state,"fiscal");
 const row=review(issued,{Financeiro:[title]});assert.equal(row.state,"linked");assert.equal(row.finValue,50000);assert.equal(row.fiscalNumber,"123");
 assert.equal(review({...os,nfseStatus:"Processando"},{Financeiro:[title]}).state,"processing");
});
test("conflicting values, legacy number, multiple titles or sparse fiscal record require review",()=>{
 assert.equal(review({...issued,nfseValue:400},{Financeiro:[title]}).state,"review");
 assert.equal(review({...os,nfseNumber:"123"},{Financeiro:[title]}).state,"review");
 assert.equal(review({...os,nfseStatus:"Autorizada"},{Financeiro:[title]}).state,"review");
 assert.equal(review(issued,{Financeiro:[title,{...title,id:"F2",value:1}]}).state,"review");
 assert.equal(review(issued,{Financeiro:[{...title,value:200,installmentCount:2,installmentNumber:1},{...title,id:"T2",value:300,installmentCount:2,installmentNumber:2}]}).state,"linked");
 assert.equal(review(issued,{Financeiro:[title],"Notas Fiscais":[{id:"F",serviceOrderId:"OS-1",status:"Emitida",invoiceNumber:"456"}]}).state,"review");
 assert.equal(review(issued,{Financeiro:[title],"Notas Fiscais":[{id:"F",serviceOrderId:"OS-1",status:"Cancelada",invoiceNumber:"123"}]}).state,"review");
});
test("no-charge and public contract are not direct collection opportunities",()=>{
 const free={...os,noCharge:true,noChargeReason:"Garantia autorizada"};
 assert.equal(review(free).state,"no-charge");assert.equal(review({...free,noChargeReason:""}).state,"review");assert.equal(review(free,{Financeiro:[title]}).state,"review");
 assert.equal(review(free,{Financeiro:[{...title,transactionType:"Pagar"}]}).state,"no-charge");
 const contract={...os,certameId:"C1"};assert.equal(review(contract).state,"contract");
 const commitment={id:"EMP1",certameId:"C1",status:"Empenho recebido",empenhoAllocations:[{id:"A1",empenhoId:"EMP1",serviceOrderId:"OS-1",amount:300}]};
 assert.equal(review(contract,{Empenhos:[commitment]}).empValue,30000);assert.equal(review(contract,{Empenhos:[commitment],Financeiro:[title]}).state,"review");
 assert.equal(review(contract,{Empenhos:[{...commitment,certameId:"C2"}]}).empValue,null);
});
test("duplicate order ID and interim stage not counted as completed receivables",()=>{
 const result=orderBillingReconciliation([os,os,{...os,id:"OS-2",status:"Serviço concluído"}],{Financeiro:[title]});assert.equal(result.rows.length,0);assert.equal(result.invalidOrders,2);
});
const actor={username:"audit",can:()=>true},now="2026-12-24T12:00:00Z";
const initial=()=>({customers:[],serviceOrders:[{...os,status:"Agendada"}],moduleRecords:{Financeiro:[]}});
test("new no-charge completion never generates a direct receivable or fiscal preparation; billable status still works",()=>{
 const before=initial(),next=structuredClone(before);
 next.serviceOrders[0]={...os,noCharge:true,noChargeReason:"Garantia confirmada",reminderDate:"2027-06-24"};
 const saved=prepareOperationalState(before,next,actor,now);
 assert.equal(saved.moduleRecords.Financeiro.length,0);assert.equal((saved.moduleRecords["Central Fiscal"]||[]).length,0);
 assert.equal(saved.moduleRecords.Lembretes.length,1);
 const billable=structuredClone(before);billable.serviceOrders[0]=os;
 const normal=prepareOperationalState(before,billable,actor,now);assert.equal(normal.moduleRecords.Financeiro.find(x=>x.serviceOrderId==="OS-1").value,500);assert.equal(normal.moduleRecords["Central Fiscal"].length,1);
});
test("legacy receivable retained, not repriced or cancelled by no-charge classification",()=>{
 const before=initial(),billable=structuredClone(before);billable.serviceOrders[0]=os;
 const closed=prepareOperationalState(before,billable,actor,now);
 const draft=structuredClone(closed);draft.serviceOrders[0]={...draft.serviceOrders[0],noCharge:true,noChargeReason:"Conferir garantia",total:800};
 const saved=prepareOperationalState(closed,draft,actor,now);
 assert.equal(saved.moduleRecords.Financeiro.find(x=>x.serviceOrderId==="OS-1").value,500);
 assert.equal(saved.moduleRecords["Central Fiscal"].length,1);
 assert.equal(orderBillingReconciliation(saved.serviceOrders,saved.moduleRecords).rows[0].state,"review");
});
