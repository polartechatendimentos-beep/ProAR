import test from "node:test";
import assert from "node:assert/strict";
import {confirmedCommissionPayment} from "../lib/commission-payment-proof.ts";
import {monthlyCommissions} from "../lib/commissions.ts";
const os={id:"OS-FICTICIA",customerId:"CLI",tech:"Técnico",status:"Concluída",date:"2026-12-20",total:200};
const entry={id:"BAIXA-1",principal:200,value:200,accountId:"BANCO",paymentDate:"2027-01-04"};
const title={id:"FIN-1",serviceOrderId:os.id,customerId:"CLI",transactionType:"Receber",value:200,settledValue:200,status:"Recebida",settlementHistory:[entry]};
const movement={id:"SET-FIN-1-BAIXA-1",titleId:"FIN-1",settlementId:entry.id,accountId:"BANCO",kind:"Baixa",signedValue:200};
const today="2027-01-05";
test("commission requires full payment evidenced by ledger, not a status, partial, or refund",()=>{
 assert.equal(confirmedCommissionPayment(os,"order",200,[title],[movement],today).paidAt,"2027-01-04");
 assert.equal(confirmedCommissionPayment(os,"order",200,[title],[],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[{...title,settlementHistory:[]}],[movement],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[{...title,settledValue:150}],[movement],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[title],[movement,{reversesMovementId:movement.id}],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[{...title,customerId:"OUTRO"}],[movement],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[title,{...title,id:"FIN-OUTRO"}],[movement],today),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[title],[movement],"2027-01-01"),null);
 assert.equal(confirmedCommissionPayment(os,"order",200,[{...title,settlementHistory:[{...entry,value:0,discount:200}]}],[{...movement,signedValue:0}],today),null);
});
test("commission reports accrued versus eligible in the month of actual payment, without releasing money",()=>{
 const input={orders:[os],sales:[],employees:[{name:"Técnico",commissionPercent:10}],financial:[title],ledger:[movement],today,month:"2027-01"};
 const [paid]=monthlyCommissions(input);assert.equal(paid.eligibleCommission,20);assert.equal(paid.commission,0);assert.equal(paid.eligibleCount,1);
 const [pending]=monthlyCommissions({...input,month:"2026-12",ledger:[]});assert.equal(pending.commission,20);assert.equal(pending.eligibleCommission,0);assert.equal(pending.pendingCommission,20);
 assert.deepEqual(monthlyCommissions({...input,orders:[os,os]}),[]);
 assert.deepEqual(monthlyCommissions({...input,orders:[{...os,status:"Não concluída"}]}),[]);
});
