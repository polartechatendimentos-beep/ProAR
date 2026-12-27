import test from "node:test";
import assert from "node:assert/strict";
import {attendanceFinanceContext,financeResponseDraft,financeQuestion} from "../lib/proar-attendance-finance.ts";
const now=new Date("2026-12-27T15:00:00Z"),phone="5517999992222";
const title={id:"FIN-1",transactionType:"Receber",serviceOrderId:"OS-1",value:180,settledValue:180,status:"Recebida",dueDate:"2026-12-25",settlementHistory:[{id:"OP-1",principal:180,value:180,accountId:"BANK-1"}],reversalHistory:[],_settlementOpening:0};
const movement={id:"SET-FIN-1-OP-1",titleId:"FIN-1",settlementId:"OP-1",kind:"Baixa",signedValue:180,accountId:"BANK-1"};
const reconciliation={id:"REC-1",movementId:movement.id,accountId:"BANK-1",reference:"reference-fixture",date:"2026-12-26",bankEvidence:{source:"manual_statement_review",amount:180,date:"2026-12-26"}};
const fixture=()=>({customers:[{id:"C1",phone,name:"Teste",status:"Ativo"},{id:"C2",phone:"5517999993333",name:"Teste",status:"Ativo"}],serviceOrders:[{id:"OS-1",customerId:"C1",nfseStatus:"Autorizada",nfseNumber:"1",nfseValue:180,nfseIssuedAt:"2026-12-26T15:00:00Z",nfseVerificationCode:"SEGREDO"},{id:"OS-2",customerId:"C2",nfseNumber:"123",nfseStatus:"Autorizada"}],moduleRecords:{Financeiro:[structuredClone(title),{...title,id:"FIN-2",serviceOrderId:"OS-2"},{...title,id:"LEGACY",serviceOrderId:undefined,client:"Teste"}],"Razão financeiro":[movement],"Conciliações":[reconciliation]}});
const consult=s=>attendanceFinanceContext(s,phone,{finance:true,fiscal:true},now);
test("exact ownership and evidenced reconciliation only; no bank or fiscal secrets",()=>{
 const s=fixture(),r=consult(s);assert.equal(r.titles.length,1);assert.equal(r.titles[0].state,"reconciled");assert.equal(r.fiscal.length,1);assert.equal(r.fiscal[0].state,"issued");
 assert.doesNotMatch(JSON.stringify(r),/SEGREDO|BANK-1|reference-fixture|FIN-2|LEGACY|OS-2/);
 assert.equal(financeResponseDraft(r,"FIN-1","title",false,now.getTime()),null);assert.match(financeResponseDraft(r,"FIN-1","title",true,now.getTime()),/conciliação bancária/);
 assert.equal(financeResponseDraft(r,"FIN-1","title",true,now.getTime()+300001),null);
 s.moduleRecords["Conciliações"]=[];assert.equal(consult(s).titles[0].state,"settled");assert.match(financeResponseDraft(consult(s),"FIN-1","title",true,now.getTime()),/conferir a conciliação/);
 s.moduleRecords["Razão financeiro"]=[];assert.equal(consult(s).titles[0].state,"review");
});
test("false payment status, mismatched ownership, legacy and reversed settlement are not confirmations",()=>{
 const s=fixture();s.moduleRecords.Financeiro[0].customerId="C2";assert.equal(consult(s).titles.length,0);assert.equal(consult(s).status,"needs_review");
 const p=fixture();Object.assign(p.moduleRecords.Financeiro[0],{settlementHistory:[],settledValue:180});assert.equal(consult(p).titles[0].state,"review");
 const r=fixture(),t=r.moduleRecords.Financeiro[0];Object.assign(t,{status:"Em aberto",settledValue:0,reversalHistory:[{id:"REV-1",settlementId:"OP-1"}]});r.moduleRecords["Razão financeiro"].push({id:"REV-FIN-1-REV-1",titleId:"FIN-1",reversesMovementId:movement.id,accountId:"BANK-1",signedValue:-180});assert.equal(consult(r).titles[0].state,"open");assert.equal(consult(r).titles[0].balanceCents,18000);
 const denied=attendanceFinanceContext(fixture(),phone,{finance:false,fiscal:false},now);assert.deepEqual(denied.titles,[]);assert.deepEqual(denied.fiscal,[]);
 assert.equal(financeQuestion("Já paguei, segue comprovante"),"payment");assert.equal(financeQuestion("Segunda via do boleto"),"second-copy");assert.equal(financeQuestion("nota fiscal"),"invoice");
});
