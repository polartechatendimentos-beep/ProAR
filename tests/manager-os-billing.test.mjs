import test from "node:test";
import assert from "node:assert/strict";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {managerBillingCandidate} from "../lib/manager-os-billing.ts";
const now="2027-01-01T15:00:00Z",actor={username:"gestor",can:()=>true};
const fixture=(extra={},finance=[])=>({customers:[{id:"C1",name:"CLIENTE FICTÍCIO"}],serviceOrders:[{id:"OS-1",customerId:"C1",client:"CLIENTE FICTÍCIO",status:"Concluída",total:700,fieldBilling:{mode:"review",recordedBy:"tecnico"},...extra}],moduleRecords:{Financeiro:finance,"Razão financeiro":[],"Livro de estoque":[]}});
const command=(s,extra={})=>({action:"os-financial-review",recordId:"OS-1",idempotencyKey:"fixture-review-1",data:{expected:managerBillingCandidate(s.serviceOrders,s.customers,s.moduleRecords,"OS-1").fingerprint,customerId:"C1",amount:700,method:"Pix",reason:"Proposta conferida pelo gestor",competenceDate:"2026-12-31",dueDate:"2027-01-05",confirmed:true,...extra}});
test("gestor confirma mesmo total registrado e gera título único com competência e vencimento explícitos",()=>{
 const s=fixture(),cmd=command(s),result=applyOperationalCommand(s,cmd,actor,now);
 const t=result.state.moduleRecords.Financeiro[0];
 assert.equal(t.value,700);assert.equal(t.status,"Em aberto");assert.equal(t.customerId,"C1");assert.equal(t.competenceDate,"2026-12-31");assert.equal(t.dueDate,"2027-01-05");assert.equal(t.settledValue,0);assert.equal(t.paymentMethodExpected,"Pix");
 assert.equal(result.state.serviceOrders[0].fieldBilling.recordedBy,"gestor");assert.equal(result.state.serviceOrders[0].status,"Concluída");
 assert.equal(result.state.moduleRecords["Central Fiscal"].length,1);assert.equal(result.state.moduleRecords["Razão financeiro"].filter(r=>r.kind==="Baixa").length,0);
 assert.equal(applyOperationalCommand(result.state,cmd,actor,now).replay,true);
 assert.throws(()=>applyOperationalCommand(result.state,{...cmd,idempotencyKey:"fixture-review-2"},actor,now),/confirmado|vinculado/);
});
test("OS antiga sem relato pode confirmar valor sem mudar total e sem presumir preço catálogo",()=>{
 const s=fixture({fieldBilling:undefined,total:700});const result=applyOperationalCommand(s,command(s),actor,now);assert.equal(result.state.moduleRecords.Financeiro[0].value,700);
 const unpriced=fixture({total:0,fieldBilling:undefined,catalogItems:[{id:"SRV-1",kind:"Serviço",quantity:1,price:0}]});assert.throws(()=>applyOperationalCommand(unpriced,command(unpriced,{amount:0}),actor,now),/valor efetivamente/);
});
test("recusa perfil sem permissão, snapshot desatualizado, confirmação e data inválidas",()=>{
 const s=fixture();assert.throws(()=>applyOperationalCommand(s,command(s),{username:"t",can:p=>p==="os.editar"},now),e=>e.status===403);
 for(const data of [{expected:"stale"},{customerId:"C2"},{confirmed:false},{competenceDate:"2027-01-02"},{dueDate:"2026-12-30"},{reason:"x"}])assert.throws(()=>applyOperationalCommand(s,command(s,data),actor,now));
 const locked=fixture();locked.moduleRecords["Fechamento financeiro"]=[{id:"fechamento",closedThrough:"2026-12"}];assert.throws(()=>applyOperationalCommand(locked,command(locked),actor,now),/período financeiro fechado/);
});
test("não duplica título legado, valor órfão, cobrança fiscal ou contrato",()=>{
 for(const s of [fixture({},[{id:"FIN-OS-OS-1",serviceOrderId:"OS-1",transactionType:"Receber",value:0,status:"Em aberto"}]),fixture({},[{id:"FIN-ORFAO",customerId:"C1",transactionType:"Receber",value:700,status:"Em aberto"}]),fixture({certameId:"CERTAME"}),fixture({contractId:"CTR"}),fixture({noCharge:true}),fixture({nfseNumber:"1"}),fixture({status:"Agendada"})])assert.throws(()=>applyOperationalCommand(s,command(s),actor,now));
 const s=fixture();s.moduleRecords["Central Fiscal"]=[{id:"FISC-OS-OS-1",serviceOrderId:"OS-1"}];assert.throws(()=>applyOperationalCommand(s,command(s),actor,now),/preparação fiscal anterior/);
});
test("revisão financeira não marca OS em aberto e não altera base anterior",()=>{
 const s=fixture(),copy=structuredClone(s);applyOperationalCommand(s,command(s),actor,now);assert.deepEqual(s,copy);
 const prior=prepareOperationalState(s,structuredClone(s),actor,now);assert.equal(prior.moduleRecords.Financeiro.length,0);
});
