import assert from "node:assert/strict";
import test from "node:test";
import {financeOverview,hybridBillingReadiness} from "../lib/automation-finance-overview.ts";
const today="2026-12-11";
const title={id:"F1",transactionType:"Receber",status:"Em aberto",value:100,settledValue:0,dueDate:today};
test("indicadores usam saldo residual, separam vencidos, hoje e sem data",()=>{
 const rows=[title,{...title,id:"F2",transactionType:"Pagar",status:"Paga parcialmente",value:80,settledValue:30,dueDate:"2026-12-10"},{...title,id:"F3",value:20,dueDate:"2026-02-30"},{...title,id:"F4",status:"Recebida",settledValue:100},{...title,id:"F5",status:"Cancelada"}];
 const before=structuredClone(rows),r=financeOverview(rows,today);
 assert.equal(r.receive.cents,12000);assert.equal(r.receive.dueTodayCents,10000);assert.equal(r.receive.undatedCents,2000);assert.equal(r.pay.overdueCents,5000);assert.equal(r.netOpenCents,7000);assert.equal(r.closed,1);assert.equal(r.cancelled,1);assert.equal(r.complete,true);assert.deepEqual(rows,before);
});
test("duplicados e inconsistências excluídos sem inventar valores",()=>{
 const r=financeOverview([title,title,{...title,id:"B",settledValue:110},{...title,id:"C",transactionType:"unknown"},{...title,id:"D",value:100.001},{...title,id:"E",status:"Recebida"}],today);
 assert.equal(r.excluded,6);assert.equal(r.receive.cents,0);assert.equal(r.complete,false);
 assert.throws(()=>financeOverview([], "2026-02-30"));
});
test("boleto consulta título único e saldo sem emissão",()=>{
 const rows=[{...title,status:"Recebida parcialmente",settledValue:25}];
 const r=hybridBillingReadiness(rows,"F1",today);
 assert.equal(r.amountCents,7500);assert.equal(r.issued,false);assert.equal(r.persisted,false);assert.equal(r.providerRequired,true);
 for(const patch of [{dueDate:"2026-12-10"},{dueDate:"2026-02-30"},{status:"Cancelada"},{transactionType:"Pagar"},{settledValue:100}])assert.throws(()=>hybridBillingReadiness([{...title,...patch}],"F1",today));
 assert.throws(()=>hybridBillingReadiness([title,title],"F1",today));
});
