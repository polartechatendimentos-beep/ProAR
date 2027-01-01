import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalState,applyOperationalCommand} from "../lib/operational-ledger.ts";
import {pdvDraftCommand,newPdvDraftId,PDV_REVIEW_STATUS} from "../lib/pdv-offline.ts";
import {pdvMarginRequirement} from "../lib/pdv-margin-approval.ts";
const manager={username:"gestor-confirmado",can:()=>true};
const seller={username:"vendedor",can:p=>p==="comercial.editar"||p==="comercial.desconto.liberar"||p==="comercial.preco.alterar"};
const now="2027-01-01T12:00:00Z";
const product={id:"P",name:"Cobre",kind:"Produto",value:100,cost:60,stockCurrent:10,costTaxPercent:10,costCardFeePercent:5,costExpensePercent:5,costMarginPercent:20};
const base=()=>({customers:[],serviceOrders:[],moduleRecords:{Produtos:[structuredClone(product)]}});
const draft=(id="VEN-MARGEM",value=95,extra={})=>({id,category:"Venda PDV",status:"Pedido confirmado",client:"Consumidor final",value,paymentMethod:"PIX",pdvPayments:[{method:"PIX",amount:value}],purchaseItems:[{id:"P",productId:"P",kind:"Produto",quantity:1,unitValue:100}],...extra});
const save=(s,sale,actor=manager)=>prepareOperationalState(s,{...structuredClone(s),moduleRecords:{...structuredClone(s.moduleRecords),Vendas:[{...sale,...(sale.pdvMarginApprovalReason&&sale.pdvMarginApprovalBasis===undefined?{pdvMarginApprovalBasis:pdvMarginRequirement(sale,s.moduleRecords.Produtos).fingerprint}:{})}]}},actor,now);
test("desconto que compromete margem impede venda de operador e não baixa estoque nem cobra",()=>{
 const s=base();assert.throws(()=>save(s,draft("VEN-MARGEM",95,{pdvMarginApprovalReason:"Tentativa de autorização",pdvMarginApprovals:[{approvedBy:"gestor-falso"}]}),seller),e=>e.status===403);
 assert.equal(s.moduleRecords.Produtos[0].stockCurrent,10);assert.equal(s.moduleRecords.Financeiro,undefined);
});
test("gestor precisa informar motivo explícito e identidade é do servidor",()=>{
 const s=base();
 for(const reason of [undefined,"curto"," ".repeat(20)])assert.throws(()=>save(s,draft("VEN-MARGEM",95,{pdvMarginApprovalReason:reason})),e=>e.code==="PDV_MARGIN_APPROVAL_REQUIRED");
 const saved=save(s,draft("VEN-MARGEM",95,{pdvMarginApprovalReason:"Margem aceita para contrato",pdvMarginApprovals:[{approvedBy:"nome fraudulento"}]}));
 const sale=saved.moduleRecords.Vendas[0],proof=sale.pdvMarginApprovals;
 assert.equal(proof.length,1);assert.equal(proof[0].approvedBy,"gestor-confirmado");assert.equal(proof[0].reason,"Margem aceita para contrato");assert.equal(sale.pdvMarginApprovalReason,undefined);assert.equal(saved.moduleRecords.Produtos[0].stockCurrent,9);
});
test("rascunho sincronizado não autoriza margem nem baixa: nova confirmação exige gestor",()=>{
 const id=newPdvDraftId();const s=base();
 const cmd=pdvDraftCommand({id,proposal:{items:[{id:"P",quantity:1,unitPrice:100}],discount:5,paymentMethod:"PIX",plannedPayments:[{method:"PIX",amount:95}]}});
 const pending=applyOperationalCommand(s,cmd,seller,now).state;
 assert.equal(pending.moduleRecords.Vendas[0].status,PDV_REVIEW_STATUS);assert.equal(pending.moduleRecords.Produtos[0].stockCurrent,10);
 assert.throws(()=>save(pending,draft(id,95,{pdvMarginApprovalReason:"Venda autorizada"}),seller),e=>e.status===403);
 const confirmed=save(pending,draft(id,95,{pdvMarginApprovalReason:"Venda autorizada pelo gestor"}));
 assert.equal(confirmed.moduleRecords.Vendas[0].pdvMarginApprovals.length,1);
 assert.equal(applyOperationalCommand(confirmed,cmd,seller,now).replay,true);
});
test("venda sem risco preserva fluxo habitual e não fabrica autorização",()=>{
 const s=save(base(),draft("VEN-NORMAL",100,{pdvMarginApprovals:[{approvedBy:"forjado"}]}),seller);
 assert.equal(s.moduleRecords.Vendas[0].pdvMarginApprovals,undefined);
 assert.equal(s.moduleRecords.Produtos[0].stockCurrent,9);
});
test("consulta de venda existente não duplica aprovação e tentativa de apagar fica neutralizada",()=>{
 const saved=save(base(),draft("VEN-MARGEM",95,{pdvMarginApprovalReason:"Margem aceita por gestor"}));
 const next=structuredClone(saved);next.moduleRecords.Vendas[0].description="Nota atualizada";next.moduleRecords.Vendas[0].pdvMarginApprovals=[];
 const updated=prepareOperationalState(saved,next,seller,now);
 assert.deepEqual(updated.moduleRecords.Vendas[0].pdvMarginApprovals,saved.moduleRecords.Vendas[0].pdvMarginApprovals);
 assert.equal(updated.moduleRecords.Produtos[0].stockCurrent,9);
});
test("preço manual reduzido com margem configurada e custo faltante exige revisão",()=>{
 const sale=draft("VEN-MARGEM",90,{purchaseItems:[{id:"P",quantity:1,unitValue:90,priceOverride:true,catalogUnitValue:100}]});
 assert.equal(pdvMarginRequirement(sale,[{...product,cost:undefined}]).configuredReview,true);
});

test("autorização não vale para custo alterado entre revisão e confirmação",()=>{
 const s=base(),sale=draft("VEN-MARGEM",95,{pdvMarginApprovalReason:"Negociação autorizada"});
 sale.pdvMarginApprovalBasis=pdvMarginRequirement(sale,s.moduleRecords.Produtos).fingerprint;
 s.moduleRecords.Produtos[0].cost=62;
 assert.throws(()=>save(s,sale),e=>e.code==="PDV_MARGIN_APPROVAL_STALE");
});
