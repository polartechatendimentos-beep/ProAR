import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PDV_TERMS,PDV_TERM_METHOD,pdvSaleDay,pdvTermSchedule,pdvTermsFrom,summarizePdvPayments} from "../lib/pdv-payments.ts";
import {customerReceivableSummary,saleReceivables} from "../lib/pdv-receivables.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {newPdvDraftId,pdvDraftCommand,PDV_REVIEW_STATUS} from "../lib/pdv-offline.ts";

const split=[{method:"PIX",amount:120.25},{method:"Cartão de crédito",amount:179.75}];
const actor={username:"caixa-teste",can:()=>true};
const now="2026-11-28T15:00:00Z";
const fixture=()=>({customers:[],serviceOrders:[],moduleRecords:{Produtos:[{id:"P-1",name:"Peça de teste",kind:"Produto",value:300,stockCurrent:4}]}});
const proposal=()=>pdvDraftCommand({id:newPdvDraftId(),proposal:{items:[{id:"P-1",quantity:1,unitPrice:300}],paymentMethod:"PIX",plannedPayments:split,discount:0}});
const restore=(state,cmd)=>applyOperationalCommand(state,cmd,actor,now);

test("Pix and card close exactly in cents; incomplete, duplicate, precision and excess fail",()=>{
  assert.equal(summarizePdvPayments(split,300).complete,true);
  assert.equal(summarizePdvPayments(split.slice(0,1),300).remaining,179.75);
  assert.equal(summarizePdvPayments([...split,split[0]],300).complete,false);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:300.001}],300).complete,false);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:301},{method:"Dinheiro",amount:10}],300).overpaid,true);
  const cash=summarizePdvPayments([{method:"PIX",amount:120},{method:"Dinheiro",amount:200}],300);
  assert.equal(cash.change,20);
  assert.deepEqual(cash.net,[{method:"PIX",amount:120},{method:"Dinheiro",amount:180}]);
});

test("offline split remains unverified; online confirmation records portions on one order and consumes stock once",()=>{
  const cmd=proposal();
  const {state:pending}=restore(fixture(),cmd);
  const before=pending.moduleRecords.Vendas[0];
  assert.equal(before.status,PDV_REVIEW_STATUS);
  assert.equal(before.pdvPayments,undefined);
  assert.deepEqual(before.pdvPaymentIntent,split.map(row=>({...row,status:"Não verificado"})));
  const incoming=structuredClone(pending);
  const order=incoming.moduleRecords.Vendas[0];
  order.pdvPayments=split;
  assert.throws(()=>prepareOperationalState(pending,incoming,actor,now),/aguarda conferência/);
  order.status="Pedido confirmado";
  order.pdvPayments=split.slice(0,1);
  assert.throws(()=>prepareOperationalState(pending,incoming,actor,now),/soma/);
  order.pdvPayments=split;
  const saved=prepareOperationalState(pending,incoming,actor,now);
  assert.deepEqual(saved.moduleRecords.Vendas[0].pdvPayments,split);
  assert.equal(saved.moduleRecords.Vendas.length,1);
  assert.equal(saved.moduleRecords.Produtos[0].stockCurrent,3);
  const cashTitles=(saved.moduleRecords.Financeiro??[]).filter(row=>row.sourceType==="PDV à vista");
  assert.equal(cashTitles.length,1);
  assert.deepEqual([cashTitles[0].value,cashTitles[0].settledValue,cashTitles[0].status],[300,300,"Recebida"]);
  assert.equal(restore(saved,cmd).replay,true);
  const changed={...cmd,data:{...cmd.data,plannedPayments:[{method:"PIX",amount:300}]}};
  assert.throws(()=>restore(saved,changed),/outra operação|dados diferentes/);
  assert.equal(restore(saved,cmd).state.moduleRecords.Produtos[0].stockCurrent,3);
});

test("recording a new online split retains historical sales without touching their data",()=>{
  const cmd=proposal();
  const old=fixture();
  old.moduleRecords.Vendas=[{id:"VEN-LEGADA",value:5,paymentMethod:"PIX",status:"Pedido confirmado"}];
  const incoming=structuredClone(old);
  incoming.moduleRecords.Vendas.push({id:cmd.recordId,status:"Pedido confirmado",value:300,paymentMethod:"PIX",pdvPayments:split,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}]});
  const saved=prepareOperationalState(old,incoming,actor,now);
  assert.deepEqual(saved.moduleRecords.Vendas[0],old.moduleRecords.Vendas[0]);
  assert.deepEqual(saved.moduleRecords.Vendas[1].pdvPayments,split);
  assert.equal(restore(saved,cmd).replay,true);
});

test("Only a cash surplus can appear beside the customer-facing total",async()=>{
  const {readFile}=await import("node:fs/promises");
  const app=await readFile(new URL("../app/page.tsx",import.meta.url),"utf8");
  const css=await readFile(new URL("../app/pdv-polartech.css",import.meta.url),"utf8");
  assert.match(app,/pdv-customer-totals[\s\S]*TOTAL DA VENDA[\s\S]*pdv-customer-change[\s\S]*breakdown\.valid&&change>0[\s\S]*TROCO EM DINHEIRO/);
  assert.match(css,/pdv-customer-totals\[data-has-change="true"\]\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:320}],300).change,0);
  assert.equal(summarizePdvPayments([{method:"PIX",amount:120},{method:"Dinheiro",amount:200}],300).change,20);
});

test("pending PDV does not silently discard conflicting or malformed intended payments",()=>{
  const cmd=proposal();
  for(const plannedPayments of [null,[null],[{method:"Vale inválido",amount:1}], [...split,split[0]],[{method:"PIX",amount:1.001}], [{method:"PIX",amount:301}]]) {
    assert.throws(()=>restore(fixture(),{...cmd,data:{...cmd.data,plannedPayments}}),error=>error.status===422&&error.code==="PDV_DRAFT_REVIEW");
  }
  const partial=[{method:"PIX",amount:100}];
  const pending=restore(fixture(),{...cmd,data:{...cmd.data,plannedPayments:partial}}).state;
  assert.deepEqual(pending.moduleRecords.Vendas[0].pdvPaymentIntent,[{...partial[0],status:"Não verificado"}]);
  assert.equal(pending.moduleRecords.Vendas[0].pdvPayments,undefined);
});

test("replay needs the original visible sale, not just the journal entry",()=>{
  const cmd=proposal(),pending=restore(fixture(),cmd).state;
  const removed=structuredClone(pending);
  removed.moduleRecords.Vendas=[];
  assert.throws(()=>restore(removed,cmd),error=>error.status===409&&error.code==="PDV_DRAFT_RECONCILE");
  assert.equal(removed.moduleRecords.Vendas.length,0);
  assert.equal(removed.moduleRecords.Produtos[0].stockCurrent,4);
  assert.equal(restore(pending,cmd).replay,true);
});

test("lost online receipt matches net split and cash change, without rebooking inventory or a payment",()=>{
  const cmd=proposal(), old=fixture();
  cmd.data.plannedPayments=[{method:"PIX",amount:120},{method:"Dinheiro",amount:200}];
  const input=structuredClone(old);
  input.moduleRecords.Vendas=[{id:cmd.recordId,status:"Pedido confirmado",category:"Venda PDV",value:300,paymentMethod:"PIX",pdvPayments:cmd.data.plannedPayments,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}]}];
  const saved=prepareOperationalState(old,input,actor,now);
  const recovered=restore(saved,cmd);
  assert.equal(recovered.replay,true);
  assert.deepEqual(recovered.state.moduleRecords.Vendas[0].pdvPayments,[{method:"PIX",amount:120},{method:"Dinheiro",amount:180}]);
  assert.equal(recovered.state.moduleRecords.Produtos[0].stockCurrent,3);
  assert.equal((recovered.state.moduleRecords.Financeiro??[]).filter(row=>row.sourceType==="PDV à vista").length,1);
  const changed={...cmd,data:{...cmd.data,plannedPayments:[{method:"PIX",amount:130},{method:"Dinheiro",amount:190}]}};
  assert.throws(()=>restore(saved,changed),error=>error.status===409);
});

const termMix=[{method:"PIX",amount:100},{method:PDV_TERM_METHOD,amount:200}];
const termTime="2026-12-01T01:00:00Z"; // 30/11 in São Paulo
const termId="VEN-PDV30-001";
const termState=(creditLimit=0)=>{
  const old=fixture();
  old.customers=[{id:"C-1",name:"CLIENTE DE TESTE",creditLimit,status:"Ativo"}];
  return old;
};
const addTermSale=(state,{saleId=termId,customerId="C-1",payments=termMix}={})=>{
  const incoming=structuredClone(state);
  (incoming.moduleRecords.Vendas??=[]).push({id:saleId,category:"Venda PDV",status:"Pedido confirmado",customerId,client:"CLIENTE DE TESTE",date:"2025-01-01",value:300,paymentMethod:payments[0].method,pdvPayments:payments,purchaseItems:[{id:"P-1",kind:"Produto",quantity:1,unitValue:300}]});
  return incoming;
};

test("term checkout covers the total without treating the deferred portion as cash",()=>{
  const summary=summarizePdvPayments(termMix,300);
  assert.equal(summary.complete,true);
  assert.equal(summary.deferred,200);
  assert.equal(summary.immediate,100);
  assert.equal(summary.change,0);
  assert.equal(pdvTermSchedule(200,DEFAULT_PDV_TERMS,pdvSaleDay(new Date(termTime)))[0].dueDate,"2026-12-30");
  assert.equal(pdvTermSchedule(200,DEFAULT_PDV_TERMS,pdvSaleDay(new Date("2026-12-01T03:00:00Z")))[0].dueDate,"2026-12-31");
});

test("term sale derives one receivable on the server and books only the paid-now portion as cash",()=>{
  const old=termState();
  const seller={username:"vendedor",can:rule=>rule==="comercial.editar"};
  const saved=prepareOperationalState(old,addTermSale(old),seller,termTime);
  const [title]=saved.moduleRecords.Financeiro;
  const paidNow=saved.moduleRecords.Financeiro.find(row=>row.sourceType==="PDV à vista");
  assert.deepEqual([paidNow.value,paidNow.settledValue,paidNow.status],[100,100,"Recebida"]);
  assert.deepEqual([title.saleId,title.customerId,title.transactionType,title.value,title.settledValue,title.status,title.competenceDate,title.dueDate],
    [termId,"C-1","Receber",200,0,"Em aberto","2026-11-30","2026-12-30"]);
  assert.equal(saved.moduleRecords.Vendas[0].pdvTermStartDate,title.competenceDate);
  assert.equal(saved.moduleRecords.Produtos[0].stockCurrent,3);
  assert.equal(saved.moduleRecords["Razão financeiro"].filter(row=>row.kind==="Baixa"&&row.titleId===title.id).length,0);
  assert.equal(saved.moduleRecords["Razão financeiro"].filter(row=>row.kind==="Baixa").reduce((sum,row)=>sum+row.signedValue,0),100);
  assert.equal(prepareOperationalState(saved,saved,seller,"2026-12-15T12:00:00Z").moduleRecords.Financeiro.length,2);
  const draft=pdvDraftCommand({id:newPdvDraftId(),proposal:{items:[{id:"P-1",quantity:1,unitPrice:300}],customerId:"C-1",discount:0,paymentMethod:"PIX",plannedPayments:termMix}});
  const pending=applyOperationalCommand(old,draft,seller,termTime).state;
  assert.equal(pending.moduleRecords.Financeiro.length,0);
  const next=structuredClone(pending);
  Object.assign(next.moduleRecords.Vendas[0],{status:"Pedido confirmado",pdvPayments:termMix});
  const confirmed=prepareOperationalState(pending,next,seller,termTime);
  const replay=applyOperationalCommand(confirmed,draft,seller,termTime);
  assert.equal(replay.replay,true);
  assert.equal(replay.state.moduleRecords.Financeiro.length,2);
});

test("term requires a valid customer and enforces the credit limit across open title balances",()=>{
  const old=termState(350);
  assert.throws(()=>prepareOperationalState(old,addTermSale(old,{customerId:"FALSO"}),actor,termTime),/cliente cadastrado/);
  const saved=prepareOperationalState(old,addTermSale(old),actor,termTime);
  const another=addTermSale(saved,{saleId:"VEN-PDV30-002"});
  assert.throws(()=>prepareOperationalState(saved,another,actor,termTime),/Limite de crédito/);
  assert.throws(()=>prepareOperationalState(old,addTermSale(old,{payments:[{method:PDV_TERM_METHOD,amount:300.001}]}),actor,termTime),/valor a prazo preenchido/);
});

test("receivable settles only by an explicit Finance action, and cancellation preserves audit and stock",()=>{
  const old=termState();
  const saved=prepareOperationalState(old,addTermSale(old),actor,termTime);
  const [title]=saved.moduleRecords.Financeiro;
  const accountId=saved.moduleRecords["Contas financeiras"][0].id;
  const command={action:"settle",recordId:title.id,idempotencyKey:"TERM_SETTLE_001",data:{principal:200,method:"PIX",accountId}};
  const paid=applyOperationalCommand(saved,command,actor,"2026-12-30T13:00:00Z").state;
  assert.equal(paid.moduleRecords.Financeiro[0].status,"Recebida");
  assert.equal(paid.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id&&row.kind==="Baixa")[0].signedValue,200);
  const cancel=(state)=>{
    const incoming=structuredClone(state);
    Object.assign(incoming.moduleRecords.Vendas[0],{status:"Cancelado",changeReason:"Cliente cancelou a compra."});
    return prepareOperationalState(state,incoming,actor,termTime);
  };
  assert.throws(()=>cancel(paid),/Estorne as baixas/);
  const canceled=cancel(saved);
  assert.equal(canceled.moduleRecords.Financeiro[0].status,"Cancelado");
  assert.equal(canceled.moduleRecords.Produtos[0].stockCurrent,4);
  assert.equal(canceled.moduleRecords.Financeiro.find(row=>row.sourceType==="PDV à vista").status,"Cancelado");
  assert.equal(canceled.moduleRecords["Razão financeiro"].filter(row=>row.kind==="Baixa"&&row.titleId===title.id).length,0);
  assert.equal(canceled.moduleRecords["Razão financeiro"].filter(row=>["Baixa","Estorno"].includes(row.kind)).reduce((sum,row)=>sum+row.signedValue,0),0);
  assert.throws(()=>applyOperationalCommand(saved,{action:"cancel",recordId:title.id,idempotencyKey:"CANCEL_TERM_DIRECT",data:{reason:"Duplicidade alegada."}},actor,termTime),/Cancele a venda no PDV/);
  const forged=structuredClone(saved);forged.moduleRecords.Financeiro[0].value=201;
  assert.throws(()=>prepareOperationalState(saved,forged,actor,termTime),/gerado pela venda/);
});

test("custom terms generate one open receivable per installment without losing a cent",()=>{
  const old=termState();
  const incoming=addTermSale(old);
  const terms={installments:3,firstDueInDays:15,intervalDays:30};
  incoming.moduleRecords.Vendas[0].pdvTerms=terms;
  const saved=prepareOperationalState(old,incoming,actor,termTime);
  assert.deepEqual(saved.moduleRecords.Financeiro.filter(row=>row.sourceType==="PDV a prazo").map(({installmentNumber,value,dueDate,status})=>({installmentNumber,value,dueDate,status})),[
    {installmentNumber:1,value:66.67,dueDate:"2026-12-15",status:"Em aberto"},
    {installmentNumber:2,value:66.67,dueDate:"2027-01-14",status:"Em aberto"},
    {installmentNumber:3,value:66.66,dueDate:"2027-02-13",status:"Em aberto"},
  ]);
  assert.deepEqual(saved.moduleRecords.Vendas[0].pdvTerms,terms);
  assert.equal(pdvTermsFrom({...terms,installments:37}),null);
  assert.equal(pdvTermsFrom({...terms,intervalDays:0}),null);
  assert.deepEqual(pdvTermSchedule(0.02,terms,"2026-11-30"),[]);
  const invalid=structuredClone(incoming);
  invalid.moduleRecords.Vendas[0].pdvTerms={...terms,firstDueInDays:0};
  assert.throws(()=>prepareOperationalState(old,invalid,actor,termTime),/dias de vencimento/);
  const edit=structuredClone(saved);
  edit.moduleRecords.Vendas[0].pdvTerms={...terms,intervalDays:60};
  assert.throws(()=>prepareOperationalState(saved,edit,actor,termTime),/não podem ser alterados/);
  const canceled=structuredClone(saved);
  Object.assign(canceled.moduleRecords.Vendas[0],{status:"Cancelado",changeReason:"Cliente cancelou a compra."});
  assert.ok(prepareOperationalState(saved,canceled,actor,termTime).moduleRecords.Financeiro.every(row=>row.status==="Cancelado"));
});

test("PDV customer receivables exclude other customers, payables, received and canceled titles",()=>{
  const items=[
    {id:"A",customerId:"C-1",value:150,settledValue:40,status:"Recebida parcialmente",dueDate:"2026-11-30",transactionType:"Receber"},
    {id:"B",customerId:"C-1",value:220,status:"Em aberto",dueDate:"2026-12-01",transactionType:"Receber"},
    {id:"C",customerId:"C-1",value:130,status:"Em aberto",dueDate:"2026-12-15",transactionType:"Receber"},
    {id:"D",customerId:"C-2",value:400,status:"Em aberto",dueDate:"2026-12-01",transactionType:"Receber"},
    {id:"E",customerId:"C-1",value:100,status:"Cancelado",dueDate:"2026-11-15",transactionType:"Receber"},
    {id:"F",customerId:"C-1",value:140,status:"Recebida",dueDate:"2026-11-15",transactionType:"Receber"},
    {id:"G",customerId:"C-1",value:170,status:"Em aberto",dueDate:"2026-11-15",transactionType:"Pagar"},
  ];
  assert.deepEqual(customerReceivableSummary(items,"C-1",row=>row.customerId,"2026-12-01"),{open:460,overdue:110,overdueCount:1,nextDue:"2026-12-01"});
  assert.deepEqual(customerReceivableSummary(items,"OUTRO",row=>row.customerId,"2026-12-01"),{open:0,overdue:0,overdueCount:0,nextDue:""});
});

test("PDV History settlement requires proper scope, valid input, and is idempotent",()=>{
  const old=termState();
  const saved=prepareOperationalState(old,addTermSale(old),actor,termTime);
  const [title]=saleReceivables(saved.moduleRecords.Financeiro,termId);
  assert.equal(saleReceivables(saved.moduleRecords.Financeiro,"VEN-OTHER").length,0);
  const settle={action:"settle",recordId:title.id,expectedRecord:title,idempotencyKey:"PDV_RECEIPT_X01",data:{pdvSaleId:termId,principal:70,method:"Pix",accountId:"DIGITAL",paymentDate:"2026-11-30"}};
  const preview=(changes)=>({...settle,data:{...settle.data,...changes}});
  assert.throws(()=>applyOperationalCommand(saved,settle,{username:"seller",can:()=>false},termTime),/não autorizada/);
  assert.throws(()=>applyOperationalCommand(saved,preview({pdvSaleId:"OUTRA-VENDA"}),actor,termTime),/não pertence/);
  assert.throws(()=>applyOperationalCommand(saved,preview({principal:201}),actor,termTime),/não ultrapasse/);
  assert.throws(()=>applyOperationalCommand(saved,preview({paymentDate:"2026-11-31"}),actor,termTime),/data do recebimento/);
  assert.throws(()=>applyOperationalCommand(saved,preview({paymentDate:"2026-12-01"}),actor,termTime),/data do recebimento/);
  assert.throws(()=>applyOperationalCommand(saved,preview({accountId:"INEXISTENTE"}),actor,termTime),/conta financeira ativa/);
  const paid=applyOperationalCommand(saved,settle,actor,termTime).state;
  const paidTitle=paid.moduleRecords.Financeiro[0];
  assert.equal(paidTitle.status,"Recebida parcialmente");
  assert.equal(paidTitle.settledValue,70);
  assert.equal(paid.moduleRecords["Razão financeiro"].filter(row=>row.titleId===title.id&&row.kind==="Baixa").length,1);
  assert.equal(applyOperationalCommand(paid,settle,actor,termTime).replay,true);
  assert.throws(()=>applyOperationalCommand(paid,{...settle,idempotencyKey:"PDV_RECEIPT_X02"},actor,termTime),/alterado por outro/);
});
