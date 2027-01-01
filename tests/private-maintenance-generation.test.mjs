import test from "node:test";
import assert from "node:assert/strict";
import {applyOperationalCommand,prepareOperationalState,financialAccountBalance,independentOperationalRows} from "../lib/operational-ledger.ts";
import {PRIVATE_PLAN_ACTIVATION_MODULE,confirmPrivateGeneration} from "../lib/private-maintenance-generation.ts";
import {PRIVATE_PLAN_MODULE} from "../lib/private-maintenance-plan-draft.ts";
import {PRIVATE_PLAN_REVIEW_MODULE} from "../lib/private-maintenance-activation.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
const now="2027-01-01T16:00:00Z",manager={username:"gestor",can:()=>true};
const draft={contractId:"MAN-2027-001",customerId:"CLI-1",service:"Higienização",scope:"Dois splits, higienização conforme acordado.",equipmentCount:2,startDate:"2027-01-01",firstDue:"2027-01-31",firstVisit:"2027-01-31",monthlyCents:10000,renewalAdjustmentBp:null};
const draftId="MAN-DRAFT-plan-draft-1",reviewId="MAN-REVIEW-plan-review-1",id="MAN-ACT-plan-generate-1";
const run=(s,action,key,data,actor=manager)=>applyOperationalCommand(s,{action,idempotencyKey:key,data},actor,now).state;
function fixture(){
 const initial={_companyId:"fixture",_revision:1,customers:[{id:"CLI-1",name:"CLIENTE TESTE",status:"Ativo"}],serviceOrders:[],moduleRecords:{Financeiro:[],PMOC:[],"Funcionários":[{id:"TEC-1",name:"Técnico Teste",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00"}]}};
 const normalized=prepareOperationalState(initial,structuredClone(initial),manager,now);
 const saved=run(normalized,"private-plan-draft","plan-draft-1",{companyId:"fixture",stateRevision:1,draft,reason:"Conferência do plano anual.",expectedPreviousId:null,confirmed:true});
 saved._revision=2;
 const review=run(saved,"private-plan-review","plan-review-1",{companyId:"fixture",stateRevision:2,draftId,draftVersion:1,contractId:draft.contractId,customerId:draft.customerId,totalCents:120000,evidence:"Contrato assinado conferido",reference:"Contrato 2027-001",reason:"Aceite de cliente conferido.",confirmed:true});
 review._revision=3;return review;
}
const data=(s,extra={})=>({companyId:"fixture",stateRevision:s._revision,draftId,reviewId,draftVersion:1,contractId:draft.contractId,customerId:draft.customerId,totalCents:120000,confirmed:true,reason:"Autorizada geração das mensalidades e visitas.",...extra});
const command=(s,extra={},key="plan-generate-1")=>({action:"private-plan-generate",idempotencyKey:key,data:data(s,extra)});
function generated(s=fixture()){return applyOperationalCommand(s,command(s),manager,now).state;}
test("gera 12 recebíveis em aberto + 2 OS rascunho em uma operação sem estoque ou caixa",()=>{
 const base=fixture(),before=structuredClone(base),result=generated(base),titles=result.moduleRecords.Financeiro,visits=result.serviceOrders,a=result.moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE][0];
 assert.equal(a.id,id);assert.equal(a.status,"Ativo");assert.equal(titles.length,12);assert.equal(titles.reduce((sum,t)=>sum+t.value,0),1200);
 assert.ok(titles.every(t=>t.settledValue===0&&t.status==="Em aberto"&&t.transactionType==="Receber"));
 assert.equal(visits.length,2);assert.ok(visits.every(v=>v.status==="Rascunho"&&!v.date&&!v.time&&!v.tech&&v.noCharge&&v.total===0));assert.deepEqual(visits.map(v=>v.privateMaintenanceTargetDate),["2027-01-31","2027-07-31"]);
 assert.deepEqual(result.moduleRecords["Razão financeiro"],base.moduleRecords["Razão financeiro"]);assert.deepEqual(result.moduleRecords["Livro de estoque"],base.moduleRecords["Livro de estoque"]);assert.deepEqual(base,before);
 assert.equal(confirmPrivateGeneration(result,id,draft.contractId,draftId,120000,reviewId),true);
 assert.equal(applyOperationalCommand(result,command(base),manager,now).replay,true);
 assert.throws(()=>applyOperationalCommand(result,command(result,{},"plan-generate-2"),manager,now));
 assert.ok(independentOperationalRows("fixture",result,base).some(r=>r.payload.module===PRIVATE_PLAN_ACTIVATION_MODULE));
});
test("bloqueia aceite incoerente, revisão antiga, empresa divergente, permissão e período fechado",()=>{
 const s=fixture();
 for(const patch of [{companyId:"outro"},{stateRevision:1},{reviewId:"MAN-OTHER"},{draftVersion:2},{totalCents:1},{confirmed:false},{reason:"x"}])assert.throws(()=>applyOperationalCommand(s,command(s,patch),manager,now));
 assert.throws(()=>applyOperationalCommand(s,command(s),{username:"gestor",can:p=>p!=="os.editar"},now),/não autorizada/);
 const modified=structuredClone(s);modified.moduleRecords[PRIVATE_PLAN_REVIEW_MODULE][0].snapshot.titleRows[0].amountCents=1;assert.throws(()=>generated(modified),/conferência não corresponde/);
 const closed=structuredClone(s);closed.moduleRecords["Fechamento financeiro"]=[{id:"CLOSE",closedThrough:"2027-01"}];assert.throws(()=>generated(closed),/período financeiro fechado/);
 const customer=structuredClone(s);customer.customers[0].status="Inativo";assert.throws(()=>generated(customer),/inativo/);
 const pmoc=structuredClone(s);pmoc.moduleRecords.PMOC.push({id:"PMOC-X",customerId:"CLI-1",status:"Ativo"});assert.throws(()=>generated(pmoc),/conferência não corresponde/);
});
test("preserva vínculo de cobrança mensal, proíbe duplicação e permite baixa formal sem duplicar",()=>{
 const s=generated(),title=s.moduleRecords.Financeiro[0],visit=s.serviceOrders[0];
 for(const mutate of [
  x=>x.moduleRecords.Financeiro[0].value=1,
  x=>x.moduleRecords.Financeiro.push({...title,id:"OUTRO"}),
  x=>x.moduleRecords.Financeiro.push({id:"AVULSO",serviceOrderId:visit.id,value:100}),
  x=>x.serviceOrders[0].noCharge=false,
  x=>x.serviceOrders[0].privateMaintenanceVisitKey="OUTRO",
  x=>x.serviceOrders.pop(),
  x=>x.moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE][0].status="Cancelado"
 ]){const bad=structuredClone(s);mutate(bad);assert.throws(()=>prepareOperationalState(s,bad,manager,now));}
 const cmd={action:"settle",idempotencyKey:"payment-fixture-plan-1",recordId:title.id,data:{principal:100,accountId:"BANK",method:"Pix",paymentDate:"2027-01-01"}};
 const paid=applyOperationalCommand(s,cmd,manager,now).state;
 assert.equal(paid.moduleRecords.Financeiro[0].settledValue,100);assert.equal(financialAccountBalance("BANK",paid.moduleRecords["Razão financeiro"]),100);
 assert.equal(applyOperationalCommand(paid,cmd,manager,now).replay,true);
 assert.equal(confirmPrivateGeneration(paid,id,draft.contractId,draftId,120000,reviewId),true);
});
test("visita só agenda com expediente e endereço reais, conclusão não cria nova cobrança",()=>{
 const s=generated(),id=s.serviceOrders[0].id;
 const next=structuredClone(s);Object.assign(next.serviceOrders[0],{status:"Agendada",date:"2027-02-01",time:"18:00",tech:"Técnico Teste",employeeId:"TEC-1",address:"Rua Fictícia, 1"});
 assert.throws(()=>prepareOperationalState(s,next,manager,now),/fora do expediente/);next.serviceOrders[0].time="10:00";
 next.serviceOrders[0].date="2028-02-01";assert.throws(()=>prepareOperationalState(s,next,manager,now),/vigência/);next.serviceOrders[0].date="2027-02-01";
 next.serviceOrders[0].tech="Outro técnico";assert.throws(()=>prepareOperationalState(s,next,manager,now),/técnico cadastrado/);next.serviceOrders[0].tech="Técnico Teste";
 const scheduled=prepareOperationalState(s,next,manager,now);const completed=structuredClone(scheduled);completed.serviceOrders[0].status="Concluída";
 const final=prepareOperationalState(scheduled,completed,manager,now);
 assert.equal(final.moduleRecords.Financeiro.length,12);assert.ok(!final.moduleRecords.Financeiro.some(r=>r.serviceOrderId===id));assert.equal(final.serviceOrders[0].noCharge,true);
});
test("recibo protegido não aparece a perfis não gestores e não pode ser sobrescrito no merge",()=>{
 const s=generated();const admin={username:"gestor",role:"Administrador",permissions:["*"]},staff={username:"financeiro",role:"Financeiro",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(s,staff,()=>true).moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE],undefined);
 const fake=structuredClone(s);fake.moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE]=[];assert.deepEqual(mergeOperationalView(s,fake,admin,()=>true).moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE],s.moduleRecords[PRIVATE_PLAN_ACTIVATION_MODULE]);
 assert.equal(s.moduleRecords[PRIVATE_PLAN_MODULE].length,1);
});

test("visita inclusa conserva a data-alvo, reserva e baixa material uma vez, sem cobrança direta",()=>{
 const s=generated();s.moduleRecords.Produtos=[{id:"P",name:"Filtro teste",stockCurrent:10,unitOfMeasure:"un"}];
 const base=prepareOperationalState(s,structuredClone(s),manager,now),visit=base.serviceOrders[0];
 const next=structuredClone(base);
 Object.assign(next.serviceOrders[0],{status:"Agendada",date:"2027-02-01",time:"10:00",tech:"Técnico Teste",employeeId:"TEC-1",address:"Rua Fictícia, 1",catalogItems:[{id:"P",kind:"Produto",quantity:3,price:20}],total:0});
 const scheduled=prepareOperationalState(base,next,manager,now);
 assert.equal(scheduled.moduleRecords.Produtos[0].stockCurrent,10);
 assert.equal(scheduled.serviceOrders[0].privateMaintenanceTargetDate,visit.privateMaintenanceTargetDate);
 const completed=structuredClone(scheduled);completed.serviceOrders[0].status="Concluída";
 const closed=prepareOperationalState(scheduled,completed,manager,now);
 assert.equal(closed.moduleRecords.Produtos[0].stockCurrent,7);
 assert.equal(closed.moduleRecords.Financeiro.length,12);
 const replay=prepareOperationalState(closed,structuredClone(closed),manager,now);
 assert.equal(replay.moduleRecords.Produtos[0].stockCurrent,7);
});

test("revisão de vigência registra somente evidência e situação atual, sem cancelar ou renovar",async()=>{
 const {privatePlanLifecycleSnapshot,PRIVATE_PLAN_LIFECYCLE_MODULE}=await import("../lib/private-maintenance-lifecycle.ts");
 const s=generated(),title=s.moduleRecords.Financeiro[0];
 const paid=applyOperationalCommand(s,{action:"settle",idempotencyKey:"partial-fixture-1",recordId:title.id,data:{principal:40,accountId:"BANK",method:"Pix",paymentDate:"2027-01-01"}},manager,now).state;
 const snapshot=privatePlanLifecycleSnapshot(paid,id);
 assert.equal(snapshot.titles.length,12);assert.equal(snapshot.visits.length,2);assert.equal(snapshot.totalCents,120000);assert.equal(snapshot.settledCents,4000);assert.equal(snapshot.openCents,116000);assert.equal(snapshot.titles[0].situation,"Parcial");
 const args={companyId:"fixture",stateRevision:paid._revision,activationId:id,intent:"Cancelamento",evidence:"Solicitação do cliente conferida",reference:"Solicitação 1",reason:"Conferência antes da decisão.",snapshot,confirmed:true};
 const command={action:"private-plan-lifecycle-review",idempotencyKey:"life-review-1",data:args};
 const result=applyOperationalCommand(paid,command,manager,now).state;
 assert.equal(result.moduleRecords[PRIVATE_PLAN_LIFECYCLE_MODULE][0].status,"Conferido — sem alteração");
 for(const name of Object.keys(paid.moduleRecords).filter(n=>n!=="Auditoria operacional"))assert.deepEqual(result.moduleRecords[name],paid.moduleRecords[name]);
 assert.deepEqual(result.serviceOrders,paid.serviceOrders);assert.equal(applyOperationalCommand(result,command,manager,now).replay,true);
 assert.throws(()=>applyOperationalCommand(result,{...command,idempotencyKey:"life-review-2"},manager,now),/mesma conferência/);
 assert.throws(()=>applyOperationalCommand(paid,{...command,data:{...args,snapshot:{...snapshot,openCents:0}}},manager,now),/mudaram/);
 assert.throws(()=>applyOperationalCommand(paid,{...command,data:{...args,stateRevision:99}},manager,now),/revisão alterada/);
 assert.throws(()=>applyOperationalCommand(paid,command,{username:"operador",can:p=>p!=="os.editar"},now),/não autorizada/);
 const staff={username:"financeiro",role:"Financeiro",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(result,staff,()=>true).moduleRecords[PRIVATE_PLAN_LIFECYCLE_MODULE],undefined);
 const fake=structuredClone(result);fake.moduleRecords[PRIVATE_PLAN_LIFECYCLE_MODULE]=[];
 assert.throws(()=>prepareOperationalState(result,fake,manager,now),/exclusivamente/);
 assert.deepEqual(mergeOperationalView(result,fake,{username:"gestor",role:"Administrador",permissions:["*"]},()=>true).moduleRecords[PRIVATE_PLAN_LIFECYCLE_MODULE],result.moduleRecords[PRIVATE_PLAN_LIFECYCLE_MODULE]);
 assert.ok(independentOperationalRows("fixture",result,paid).some(r=>r.payload.module===PRIVATE_PLAN_LIFECYCLE_MODULE));
});
test("revisão não confunde cancelamento, baixa formal ou dados ausentes",async()=>{
 const {privatePlanLifecycleSnapshot}=await import("../lib/private-maintenance-lifecycle.ts");
 const s=generated(),bad=structuredClone(s);bad.moduleRecords.Financeiro[0].settledValue=100;
 assert.throws(()=>privatePlanLifecycleSnapshot(bad,id),/baixas ou saldo/i);
 const missing=structuredClone(s);delete missing.moduleRecords.Financeiro[0].settledValue;
 assert.throws(()=>privatePlanLifecycleSnapshot(missing,id),/baixas ou saldo/i);
 const canceled=structuredClone(s);canceled.moduleRecords.Financeiro[0].status="Cancelada";
 const snapshot=privatePlanLifecycleSnapshot(canceled,id);assert.equal(snapshot.canceledCents,10000);assert.equal(snapshot.openCents,110000);assert.equal(snapshot.settledCents,0);
 const changed=structuredClone(s);changed.serviceOrders.pop();assert.throws(()=>privatePlanLifecycleSnapshot(changed,id),/divergentes/);
});

test("prévia de cancelamento separa parcelas e visitas sem alterar o histórico",async()=>{
 const {privatePlanLifecycleSnapshot}=await import("../lib/private-maintenance-lifecycle.ts");
 const {previewPrivatePlanDecision}=await import("../lib/private-maintenance-decision-preview.ts");
 const s=generated(),p=applyOperationalCommand(s,{action:"settle",idempotencyKey:"partial-decision-1",recordId:s.moduleRecords.Financeiro[5].id,data:{principal:40,accountId:"BANK",method:"Pix",paymentDate:"2027-01-01"}},manager,now).state;
 // A prévia recebe uma OS executada, outra ainda não programada.
 p.serviceOrders[0].status="Concluída";p.serviceOrders[0].checkInAt=now;
 const snapshot=privatePlanLifecycleSnapshot(p,id);
 const reviewed=run(p,"private-plan-lifecycle-review","life-decision-1",{companyId:"fixture",stateRevision:p._revision,activationId:id,intent:"Cancelamento",evidence:"Contrato ou aditivo conferido",reference:"Contrato 123",reason:"Conferência para simulação.",snapshot,confirmed:true});
 const before=structuredClone(reviewed),preview=previewPrivatePlanDecision(reviewed,id,"Cancelamento","2027-03-31","2027-01-01");
 assert.equal(preview.persisted,false);assert.equal(preview.titles.length,12);assert.equal(preview.visits.length,2);
 assert.equal(preview.titles[2].disposition,"Preservar histórico");assert.equal(preview.titles[5].disposition,"Preservar histórico");
 assert.equal(preview.titles[6].disposition,"Avaliar cobrança futura");assert.equal(preview.futureOpenCents,80000);assert.equal(preview.protectedOpenCents,36000);
 assert.equal(preview.visits[0].disposition,"Preservar histórico");assert.equal(preview.visits[1].disposition,"Avaliar visita futura");assert.deepEqual(reviewed,before);
 assert.throws(()=>previewPrivatePlanDecision(reviewed,id,"Cancelamento","2026-12-31","2027-01-01"),/data atual/);
 const stale=structuredClone(reviewed);stale.serviceOrders[1].status="Cancelada";
 assert.throws(()=>previewPrivatePlanDecision(stale,id,"Cancelamento","2027-03-31","2027-01-01"),/última conferência/);
 assert.throws(()=>previewPrivatePlanDecision(reviewed,id,"Renovação","2028-01-01","2027-01-01"),/última conferência/);
});
test("prévia de renovação não sobrepõe vigências nem gera um plano novo",async()=>{
 const {privatePlanLifecycleSnapshot}=await import("../lib/private-maintenance-lifecycle.ts");
 const {previewPrivatePlanDecision}=await import("../lib/private-maintenance-decision-preview.ts");
 const s=generated(),snapshot=privatePlanLifecycleSnapshot(s,id),reviewed=run(s,"private-plan-lifecycle-review","life-renewal-1",{companyId:"fixture",stateRevision:s._revision,activationId:id,intent:"Renovação",evidence:"Contrato ou aditivo conferido",reference:"Contrato 123",reason:"Conferência para renovação.",snapshot,confirmed:true});
 assert.throws(()=>previewPrivatePlanDecision(reviewed,id,"Renovação","2027-12-31","2027-01-01"),/sobrepor/);
 const r=previewPrivatePlanDecision(reviewed,id,"Renovação","2028-01-01","2027-01-01");
 assert.equal(r.nextStart,"2028-01-01");assert.equal(r.futureOpenCents,0);assert.equal(r.protectedOpenCents,120000);assert.ok(r.visits.every(v=>v.disposition==="Preservar histórico"));assert.equal(reviewed.moduleRecords.Financeiro.length,12);assert.equal(reviewed.serviceOrders.length,2);
});
