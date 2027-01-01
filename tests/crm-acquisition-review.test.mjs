import test from "node:test";
import assert from "node:assert/strict";
import {acquisitionReviewCandidate} from "../lib/crm-acquisition-review.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
const now="2027-01-01T16:00:00Z",actor={username:"gestor",can:()=>true};
const quote={id:"ORC-CRM-ABC",customerId:"CLI-1",client:"CLIENTE TESTE",status:"Em elaboração",crmLeadKey:"a".repeat(64),crmContactKey:"b".repeat(64),crmOriginChannel:"2",crmOriginAccount:"551721222806",crmOriginInstance:"ficticia",crmSourceEventId:"m1",crmAcquisitionSource:"Não informada",value:700,purchaseItems:[]};
const state=()=>({_companyId:"fixture",_revision:3,customers:[{id:"CLI-1",name:"CLIENTE TESTE",status:"Ativo"}],serviceOrders:[],moduleRecords:{Orçamentos:[quote],Financeiro:[{id:"FIN-OLD",value:150,status:"Em aberto"}],Vendas:[]}});
const command=(s,extra={})=>({idempotencyKey:"review-source-1",action:"crm-source-review",recordId:quote.id,data:{companyId:"fixture",stateRevision:s._revision,expected:acquisitionReviewCandidate(s,quote.id)?.fingerprint,customerId:"CLI-1",source:"Instagram",evidence:"Declaração do cliente",reason:"Cliente confirmou a origem na conversa.",confirmed:true,...extra}});
test("one supervised revision records prior unknown, explicit evidence and actor; no other business writes",()=>{
 const before=state(),cmd=command(before),result=applyOperationalCommand(before,cmd,actor,now),after=result.state;
 assert.equal(result.replay,false);assert.equal(after.moduleRecords.Orçamentos[0].crmAcquisitionSource,"Instagram");
 const proof=after.moduleRecords.Orçamentos[0].crmAcquisitionReview;
 assert.equal(proof.previous,"Não informada");assert.equal(proof.reviewedBy,"gestor");assert.equal(proof.evidence,"Declaração do cliente");assert.equal(proof.operationId,cmd.idempotencyKey);
 assert.deepEqual(after.moduleRecords.Financeiro,before.moduleRecords.Financeiro);assert.deepEqual(after.moduleRecords.Vendas,before.moduleRecords.Vendas);assert.deepEqual(after.serviceOrders,before.serviceOrders);assert.deepEqual(after.customers,before.customers);
 assert.equal(after.moduleRecords.Orçamentos[0].value,700);assert.equal(after.moduleRecords["Auditoria operacional"].length,1);assert.equal(quote.crmAcquisitionSource,"Não informada");
 assert.equal(applyOperationalCommand(after,cmd,actor,now).replay,true);
 assert.throws(()=>applyOperationalCommand(after,{...cmd,idempotencyKey:"review-source-2"},actor,now),/revisão alterada/);
});
test("reject stale, invalid or unauthorized corrections and any existing historical conversion",()=>{
 const base=state(),cmd=command(base);for(const data of [{companyId:"other"},{stateRevision:2},{expected:"outdated"},{customerId:"other"},{source:"fake"},{evidence:"fake"},{reason:"curto"},{confirmed:false}])assert.throws(()=>applyOperationalCommand(base,{...cmd,data:{...cmd.data,...data}},actor,now));
 assert.throws(()=>applyOperationalCommand(base,cmd,{username:"atendente",can:p=>p==="comercial.editar"},now),/não autorizada: aprovacoes.aprovar/i);
 for(const changed of [{crmAcquisitionSource:"Site"},{crmAcquisitionReview:{}},{status:"Convertido em OS"},{crmOriginAccount:undefined}]){
   const s=state();s.moduleRecords.Orçamentos=[{...quote,...changed}];assert.equal(acquisitionReviewCandidate(s,quote.id),null);
 }
 for(const module of ["serviceOrders","Vendas"]){const s=state(),linked={id:"LINK",sourceBudgetId:quote.id,status:"Cancelado"};if(module==="Vendas")s.moduleRecords.Vendas=[linked];else s.serviceOrders=[linked];assert.equal(acquisitionReviewCandidate(s,quote.id),null);}
});
test("generic state saves must preserve manager review; forged or changed proof is blocked",()=>{
 const before=state(),after=applyOperationalCommand(before,command(before),actor,now).state;
 const overwritten=structuredClone(after);overwritten.moduleRecords.Orçamentos[0].crmAcquisitionReview.reason="Outra declaração";
 assert.throws(()=>prepareOperationalState(after,overwritten,actor,now),/conferência gerencial/);
 const forged=structuredClone(before);forged.moduleRecords.Orçamentos[0].crmAcquisitionReview={reviewedBy:"fake"};
 assert.throws(()=>prepareOperationalState(before,forged,actor,now),/conferência gerencial/);
 const erased=structuredClone(after);erased.moduleRecords.Orçamentos=[];
 assert.throws(()=>prepareOperationalState(after,erased,actor,now),/preserv(?:ar|e) o histórico/i);
});

test("supervised source remains auditable and flows to subsequent sale without altering commercial terms",()=>{
 const before=state(),reviewed=applyOperationalCommand(before,command(before),actor,now).state;
 // Manager records a legitimate approved quote before conversion, keeping review immutable.
 const eligible=structuredClone(reviewed);
 eligible.moduleRecords.Orçamentos[0]={...eligible.moduleRecords.Orçamentos[0],status:"Aprovado",endDate:"2099-12-31",purchaseItems:[{id:"SRV",kind:"Serviço",description:"Instalação",quantity:1,unitValue:700}]};
 const next=structuredClone(eligible),q=next.moduleRecords.Orçamentos[0];q.status="Convertido em venda";
 next.moduleRecords.Vendas=[{...q,id:"VEN-1",sourceBudgetId:q.id,status:"Pedido confirmado"}];
 const converted=prepareOperationalState(eligible,next,actor,now);
 assert.equal(converted.moduleRecords.Vendas[0].crmAcquisitionSource,"Instagram");
 assert.equal(converted.moduleRecords.Vendas[0].crmAcquisitionReview,undefined);
 assert.equal(converted.moduleRecords.Orçamentos[0].crmAcquisitionReview.previous,"Não informada");
 assert.equal(converted.moduleRecords.Vendas[0].value,700);
 assert.equal(acquisitionReviewCandidate(converted,q.id),null);
});
