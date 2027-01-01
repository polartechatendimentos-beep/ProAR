import {test} from "node:test";
import assert from "node:assert/strict";
import {mobileOwnerSummary,ownerSummaryAllowed} from "../lib/mobile-owner-summary.ts";
import {budgetVersion} from "../lib/budget-link.ts";
import {createOfflineSnapshot,createDayPackage} from "../lib/mobile-day-policy.ts";
const today="2027-01-01";
const order={id:"OS-1",status:"Concluída",total:700,customerId:"C1",checkOutAt:"2027-01-01T11:00:00Z"};
const entry={id:"1",value:250,principal:250,accountId:"CASH",paymentDate:today};
const title={id:"FIN-1",serviceOrderId:order.id,customerId:"C1",transactionType:"Receber",value:700,settledValue:250,status:"Recebida parcialmente",competenceDate:today,valueSyncSource:"Valor acordado na OS",settlementHistory:[entry]};
const movement={id:"SET-FIN-1-1",titleId:"FIN-1",settlementId:"1",kind:"Baixa",signedValue:250,accountId:"CASH",paymentDate:today};
const summary=(finance=[title],ledger=[movement],orders=[order],extra={})=>mobileOwnerSummary(orders,{Financeiro:finance,"Razão financeiro":ledger,...extra},today,true);
test("painel distingue faturamento nominal, baixa comprovada e saldo; atraso atravessa mês",()=>{
 const result=summary([title],[movement],[order,{id:"OLD",status:"Agendada",date:"2026-12-30"},{id:"TODAY",status:"Aberta",date:today},{id:"YEST",status:"Concluída",checkOutAt:"2027-01-01T01:00:00Z"},{id:"UNDATED",status:"Concluída"}]);
 assert.equal(result.finance.revenueCents,70000);assert.equal(result.finance.receivedCents,25000);assert.equal(result.finance.receivableCents,45000);
 assert.deepEqual(result.os,{today:1,overdue:1,completedToday:1,completedUndated:1,unassigned:2});
});
test("sem fonte ou baixa comprovada não inventa zero nem saldo; rejeita catálogo",()=>{
 const missing=mobileOwnerSummary([],{},today,true);
 assert.equal(missing.finance.available,false);assert.equal(missing.finance.receivedCents,null);
 const bad=summary([{...title,valueSyncSource:"Catálogo — conferir"}],[]);
 assert.equal(bad.finance.revenueCents,null);assert.equal(bad.finance.receivableCents,null);assert.equal(bad.finance.receivedCents,null);assert.equal(bad.finance.receiptReview,1);
 const paid=summary([{...title,settledValue:700,status:"Recebida",settlementHistory:[]}],[]);
 assert.equal(paid.finance.receivedCents,null);assert.equal(paid.finance.receivableCents,null);
});
test("estorno do mês anterior ao período de pagamento é abatido no mês correto",()=>{
 const old={...entry,paymentDate:"2026-12-30"};
 const reversed={...title,status:"Em aberto",settledValue:0,settlementHistory:[old],reversalHistory:[{id:"R",settlementId:"1",createdAt:"2027-01-01T10:00:00Z"}]};
 const reverse={id:"REV-FIN-1-R",kind:"Estorno",titleId:"FIN-1",accountId:"CASH",signedValue:-250,reversesMovementId:movement.id,createdAt:"2027-01-01T10:00:00Z"};
 const result=summary([reversed],[{...movement,paymentDate:old.paymentDate},reverse]);
 assert.equal(result.finance.receivedCents,-25000);assert.equal(result.finance.receivableCents,70000);
});
test("origem duplicada, movimento órfão e valor pendente não viram receita comprovada",()=>{
 const result=summary([title,{...title,id:"FIN-2"}],[movement]);assert.equal(result.finance.revenueCents,null);assert.equal(result.finance.receivedCents,null);
 assert.equal(summary([title],[movement,{...movement,id:"EXTRA"}]).finance.receivedCents,null);
 assert.equal(summary([title],[movement],[{...order,fieldBilling:{mode:"review"}}]).finance.revenueCents,null);
});
test("contabiliza só decisão datada vinculada à versão atual do orçamento",()=>{
 const q={id:"ORC-1",status:"Aprovado",value:700};
 const result=summary([],[],[],{"Orçamentos":[{...q,clientApproval:{decision:"Aprovado",at:"2027-01-01T10:00:00Z",version:budgetVersion(q)}},{id:"ORC-2",status:"Aprovado",date:today}]});
 assert.deepEqual(result.quotes,{available:true,won:1,lost:0,review:1});
});
test("perfil técnico não recebe painel e cópia offline elimina agregados",()=>{
 assert.equal(ownerSummaryAllowed({username:"t",role:"Técnico"},true),false);
 assert.equal(ownerSummaryAllowed({username:"g",role:"Administrador"},false),false);
 assert.equal(ownerSummaryAllowed({username:"g",role:"Administrador"},true),true);
 const now=Date.parse("2027-01-01T12:00:00Z"),data={mode:"operational",user:{scope:"fixture:g"},orders:[],offlineAccessUntil:now+3600000,ownerSummary:summary()};
 assert.equal(createOfflineSnapshot(data,now).data.ownerSummary,undefined);
 assert.equal(createDayPackage(data,now).data.ownerSummary,undefined);
});
