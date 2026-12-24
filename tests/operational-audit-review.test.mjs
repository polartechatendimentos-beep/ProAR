import test from "node:test";
import assert from "node:assert/strict";
import { fiscalReviewState, operationalOrderReview, legacySettlementNeedsReview } from "../lib/operational-review-queue.ts";
import { contactReviewRequired } from "../lib/customer-contact-review.ts";
import { pmocPlanReadiness, pmocEquipmentMatches } from "../lib/pmoc-plan-readiness.ts";

const d=new Date("2026-12-23T23:00:00-03:00");
const completed={id:"OS-1",status:"Concluída",client:"Cliente",date:"2026-12-22",service:"Instalação"};
test("revisão separa atrasadas, não atribuídas e faturamento sem alterar base",()=>{
 const orders=[{...completed,id:"OS-2",status:"Aberta",tech:"Não definido"},completed,{...completed,id:"OS-3",status:"Cancelada"},{...completed,id:"OS-4",noCharge:true,noChargeReason:"Garantia"},{...completed,id:"OS-5",status:"Aguardando material",tech:"Técnico A"}];
 const before=JSON.stringify(orders);
 const found=operationalOrderReview(orders,{},d);
 assert.deepEqual(found.map(item=>`${item.id}/${item.bucket}`),["OS-1/Faturamento","OS-2/Atrasadas","OS-2/Sem técnico"]);
 assert.equal(JSON.stringify(orders),before);
});
test("documento aprovado, ausência de cobrança, processamento e erros não sugerem emissão duplicada",()=>{
 assert.equal(fiscalReviewState(completed),"pending");
 assert.equal(fiscalReviewState({...completed,nfseStatus:"Autorizada"}),"documented");
 assert.equal(fiscalReviewState(completed,[{serviceOrderId:"OS-1",status:"Autorizada"}]),"documented");
 assert.equal(fiscalReviewState(completed,[{serviceOrderId:"OS-99",status:"Autorizada"}]),"pending");
 assert.equal(fiscalReviewState({...completed,noCharge:true,noChargeReason:"Garantia"}),"no-charge");
 assert.equal(fiscalReviewState({...completed,noCharge:true}),"review");
 assert.equal(fiscalReviewState({...completed,nfseStatus:"Processando"}),"processing");
 assert.equal(fiscalReviewState({...completed,nfseStatus:"Cancelada"}),"review");
 assert.equal(fiscalReviewState({...completed,nfseNumber:"123"}),"review");
});
test("cadastro ativo exige revisão somente quando não há contato numérico brasileiro válido identificado",()=>{
 assert.equal(contactReviewRequired({status:"Ativo",phone:"",whatsapp:"+55 (17) 99999-8888"}),false);
 assert.equal(contactReviewRequired({status:"Ativo",phone:"(17) 3255-1000"}),false);
 assert.equal(contactReviewRequired({status:"Ativo",phone:"a confirmar"}),true);
 assert.equal(contactReviewRequired({status:"Ativo",phone:"99999"}),true);
 assert.equal(contactReviewRequired({status:"Inativo",phone:""}),false);
});
test("baixa legada vira aviso sem interferência em títulos válidos",()=>{
 assert.equal(legacySettlementNeedsReview({id:"FIN1",status:"Em aberto",settledValue:100}),true);
 assert.equal(legacySettlementNeedsReview({status:"Recebida",settledValue:0}),true);
 assert.equal(legacySettlementNeedsReview({settledValue:100,settlementHistory:[{id:"B1"}]}),false);
 assert.equal(legacySettlementNeedsReview({settledValue:0}),false);
});
test("plano só fica pronto com cliente, data, RT e equipamentos confirmados da mesma unidade",()=>{
 const plan={id:"PMOC1",client:"Cliente A",customerId:"C1",unitId:"U1",periodicity:"Mensal",startsAt:"2026-12-01",technicalResponsible:"RT confirmado",equipmentIds:["E1"]};
 const customers=[{id:"C1"}]; const equipment=[{id:"E1",customerId:"C1",unitId:"U1",status:"Ativo"}];
 assert.deepEqual(pmocPlanReadiness(plan,customers,equipment,"2026-12-23"),[]);
 assert.ok(pmocPlanReadiness({...plan,equipmentIds:["E2"]},customers,equipment,"2026-12-23").length);
 assert.ok(pmocPlanReadiness({...plan,startsAt:"2026-02-30"},customers,equipment,"2026-12-23").length);
 assert.ok(pmocPlanReadiness({...plan,lastServiceAt:"2027-01-01"},customers,equipment,"2026-12-23").length);
 assert.ok(pmocPlanReadiness({...plan,technicalResponsible:""},customers,equipment,"2026-12-23").length);
 assert.equal(pmocEquipmentMatches(plan,{...equipment[0],customerId:"C2"}),false);
 assert.equal(pmocEquipmentMatches(plan,{...equipment[0],unitId:"U2"}),false);
 assert.equal(pmocEquipmentMatches(plan,{...equipment[0],status:"Inativo"}),false);
});
