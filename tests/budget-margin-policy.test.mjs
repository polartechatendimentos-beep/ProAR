import test from "node:test";
import assert from "node:assert/strict";
import {budgetApprovalRequirement,validBudgetConversionApproval} from "../lib/budget-approval-risk.ts";
import {prepareOperationalState,applyOperationalCommand} from "../lib/operational-ledger.ts";
const actor={username:"gestor",can:()=>true},seller={username:"vendedor",can:permission=>permission==="comercial.editar"};
const now="2027-01-01T12:00:00Z";
const p={id:"P",name:"Cobre",kind:"Produto",cost:60,stockCurrent:10,costTaxPercent:10,costCardFeePercent:5,costExpensePercent:5,costMarginPercent:20};
const quote=(discount=5)=>({id:"Q",name:"Proposta",client:"CLIENTE",customerId:"C",value:100-discount,discount,status:"Em elaboração",purchaseItems:[{id:"P",productId:"P",description:"Cobre",quantity:1,unitValue:100,kind:"Produto"}]});
const state=()=>({customers:[{id:"C",name:"CLIENTE",status:"Ativo"}],serviceOrders:[],moduleRecords:{Produtos:[structuredClone(p)],Orçamentos:[]}});
const save=(s,q,a=actor)=>prepareOperationalState(s,{...structuredClone(s),moduleRecords:{...structuredClone(s.moduleRecords),Orçamentos:[q]}},a,now);
const approve=(s,id,a=actor)=>applyOperationalCommand(s,{action:"approval-decide",recordId:id,data:{decision:"Aprovado",reason:"Margem negociada, autorizada"},idempotencyKey:crypto.randomUUID()},a,now).state;
test("margem mínima cadastrada exige aprovação mesmo com desconto dentro da alçada",()=>{
 const risk=budgetApprovalRequirement(quote(),[p],10);
 assert.equal(risk.required,true);assert.equal(risk.belowTarget,true);assert.equal(risk.knownLoss,false);
 assert.equal(budgetApprovalRequirement(quote(0),[p],10).required,false);
 const saved=save(state(),quote(),seller);const req=saved.moduleRecords["Aprovações"][0];
 assert.equal(req.status,"Pendente");assert.match(req.reason,/margem mínima/);
 assert.equal(saved.moduleRecords.Orçamentos[0].approvalStatus,"Pendente");
 assert.throws(()=>approve(saved,req.id,seller),e=>e.status===403);
 const approved=approve(saved,req.id);assert.equal(approved.moduleRecords.Orçamentos[0].approvalStatus,"Aprovado");
});
test("aprovação é vinculada a custo, impostos, taxas, margem mínima e composição",()=>{
 const q=quote();const risk=budgetApprovalRequirement(q,[p]);
 const approval={sourceModule:"Orçamentos",sourceId:q.id,status:"Aprovado",decidedBy:"gestor",controlFingerprint:risk.fingerprint};
 assert.equal(validBudgetConversionApproval(q,[p],[approval]),true);
 for(const patch of [{cost:61},{costTaxPercent:11},{costCardFeePercent:6},{costMarginPercent:21},{costExpensePercent:6}])assert.equal(validBudgetConversionApproval(q,[{...p,...patch}],[approval]),false);
 assert.equal(validBudgetConversionApproval(quote(6),[p],[approval]),false);
});
test("edição do custo exige nova análise sem apagar histórico",()=>{
 const s=save(state(),quote());const old=s.moduleRecords["Aprovações"][0];
 const approved=approve(s,old.id);const next=structuredClone(approved);next.moduleRecords.Produtos[0].cost=61;
 const revised=prepareOperationalState(approved,next,actor,now);
 assert.equal(revised.moduleRecords.Orçamentos[0].approvalStatus,"Pendente");
 assert.equal(revised.moduleRecords["Aprovações"].find(r=>r.id===old.id).status,"Aprovado");
 assert.equal(revised.moduleRecords["Aprovações"].filter(r=>r.status==="Pendente").length,1);
});
test("desconto sem dados de custo, mas com margem cadastrada, demanda revisão gerencial",()=>{
 const r=budgetApprovalRequirement(quote(),[{...p,cost:undefined}]);
 assert.equal(r.configuredReview,true);assert.equal(r.required,true);
 assert.equal(budgetApprovalRequirement(quote(),[{id:"P"}]).required,false);
});
test("alterar a política de margem exige privilégio de aprovação",()=>{
 const s=state(),n=structuredClone(s);n.moduleRecords.Produtos[0].costMarginPercent=5;
 assert.throws(()=>prepareOperationalState(s,n,{username:"estoquista",can:permission=>permission==="estoque.editar"},now),e=>e.status===403);
 assert.equal(prepareOperationalState(s,n,actor,now).moduleRecords.Produtos[0].costMarginPercent,5);
});
test("aprovação de análise obsoleta não pode ser registrada",()=>{
 const s=save(state(),quote());const old=s.moduleRecords["Aprovações"][0];const stale=structuredClone(s);stale.moduleRecords.Produtos[0].cost=65;
 assert.throws(()=>approve(stale,old.id),e=>e.code==="STALE_BUDGET_APPROVAL");
});
