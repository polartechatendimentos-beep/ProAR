import test from "node:test";import assert from "node:assert/strict";
import {ORDER_COST_MODULE,validOrderCostEntry,orderCostEntryHistory,verifyNewOrderCostEntry} from "../lib/order-cost-entries.ts";
import {orderCostEvidence} from "../lib/order-cost-evidence.ts";
import {budgetApprovalRequirement,validBudgetConversionApproval,commercialDiscountLimit,validDiscountLimit} from "../lib/budget-approval-risk.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
const order={id:"OS1",status:"Concluída",client:"Teste",customerId:"C1",total:200,materialCost:20,laborCost:20,travelCost:0,otherCosts:0,commission:0};
const entry={id:"OCOST-one",serviceOrderId:"OS1",supersedesId:null,materialMode:"stock",amounts:{materialCost:null,laborCost:50,travelCost:15,otherCosts:0,commission:0},reason:"Conferido com documentos",createdAt:"2026-12-24T05:00:00Z",status:"Ativo"};
const ledger=[{id:"CONSUMPTION-a",serviceOrderId:"OS1",quantity:-2,unitCostReferenceCents:1000}];
test("cost journal replaces manual values without counting stock twice; unknown stays unknown",()=>{
 assert.equal(validOrderCostEntry(entry),true);
 const e=orderCostEvidence(order,[],ledger,[entry]);assert.equal(e.materials,20);assert.equal(e.identified,85);assert.equal(e.result,115);
 assert.equal(orderCostEvidence(order,[],[],[entry]).result,null);
 const correction={...entry,id:"OCOST-two",supersedesId:entry.id,amounts:{...entry.amounts,laborCost:60}};
 assert.equal(orderCostEvidence(order,[],ledger,[correction,entry]).result,105);
 assert.equal(order.laborCost,20);assert.equal(orderCostEntryHistory([entry,{...correction,id:"OCOST-three"},correction],"OS1").conflict,true);
 assert.equal(orderCostEvidence(order,[],ledger,[entry,{...correction,id:"OCOST-three"},correction]).result,null);
 const manual={...entry,materialMode:"manual",amounts:{...entry.amounts,materialCost:25}};assert.equal(orderCostEvidence(order,[],ledger,[manual]).result,null);
});
test("cost revision requires completed order, matching parent, explicit cents and authorized finance access",()=>{
 assert.throws(()=>verifyNewOrderCostEntry(entry,[],[{...order,status:"Aberta"}]),/concluída/);
 assert.throws(()=>verifyNewOrderCostEntry({...entry,id:"OCOST-two"},[entry],[order]),/atualizado/);
 assert.equal(validOrderCostEntry({...entry,amounts:{...entry.amounts,laborCost:1.001}}),false);
 const base={customers:[{id:"C1",name:"Teste"}],serviceOrders:[order],moduleRecords:{[ORDER_COST_MODULE]:[]}};
 const next=structuredClone(base);next.moduleRecords[ORDER_COST_MODULE]=[entry];
 assert.throws(()=>prepareOperationalState(base,next,{username:"viewer",can:()=>false}),error=>error.status===403);
 const actor={username:"finance",can:()=>true};const baseline=prepareOperationalState(base,structuredClone(base),actor);const candidate=structuredClone(baseline);candidate.moduleRecords[ORDER_COST_MODULE]=[entry];const saved=prepareOperationalState(baseline,candidate,actor);
 assert.equal(saved.moduleRecords[ORDER_COST_MODULE].length,1);
 assert.deepEqual(saved.moduleRecords["Razão financeiro"],baseline.moduleRecords["Razão financeiro"]);assert.deepEqual(saved.moduleRecords["Livro de estoque"],baseline.moduleRecords["Livro de estoque"]);
 const altered=structuredClone(saved);altered.moduleRecords[ORDER_COST_MODULE][0].amounts.laborCost=5;
 assert.throws(()=>prepareOperationalState(saved,altered,actor),/imutável/);
 const technician={username:"tech",role:"Técnico",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(saved,technician,()=>true).moduleRecords[ORDER_COST_MODULE],undefined);
 assert.equal(mergeOperationalView(saved,{moduleRecords:{[ORDER_COST_MODULE]:[]}},technician,()=>true).moduleRecords[ORDER_COST_MODULE].length,1);
});
test("combined item discounts require genuine approved request, never browser flag alone",()=>{
 const budget={id:"ORC1",value:80,discount:0,discountPercent:0,purchaseItems:[{productId:"P1",quantity:1,unitValue:100,discountPercent:20}],approvalRequired:true,approvalStatus:"Aprovado"};
 const catalog=[{id:"P1",cost:90}];const risk=budgetApprovalRequirement(budget,catalog);
 assert.equal(risk.required,true);assert.equal(risk.knownLoss,true);assert.equal(risk.discountPercent,20);
 assert.equal(validBudgetConversionApproval(budget,catalog,[]),false);
 assert.equal(validBudgetConversionApproval(budget,catalog,[{sourceModule:"Orçamentos",sourceId:"ORC1",status:"Aprovado",decidedBy:"gestor",controlFingerprint:risk.fingerprint}]),true);
 assert.equal(validBudgetConversionApproval({...budget,value:70},catalog,[{sourceModule:"Orçamentos",sourceId:"ORC1",status:"Aprovado",decidedBy:"gestor",controlFingerprint:risk.fingerprint}]),false);
 const base={customers:[],serviceOrders:[],moduleRecords:{Produtos:[{...catalog[0],name:"Produto",stockCurrent:2}],Orçamentos:[budget],Vendas:[],Aprovações:[]}};
 const next=structuredClone(base);next.moduleRecords.Vendas=[{id:"S1",sourceBudgetId:"ORC1",status:"Pedido confirmado",value:80}];next.moduleRecords.Orçamentos[0].status="Convertido em pedido";
 assert.throws(()=>prepareOperationalState(base,next,{username:"vendedor",can:()=>true}),/aprovação gerencial/);
});

test("individual discount authority uses exact employee login and never bypasses known economic loss",()=>{
 const employees=[{employeeUsername:"Bruna",employeeDiscountLimitPercent:5,status:"Ativo"},{employeeUsername:"gerente",employeeDiscountLimitPercent:20,status:"Ativo"}];
 const budget={id:"ORC1",value:90,discount:10,discountPercent:10,purchaseItems:[{productId:"P1",quantity:1,unitValue:100,discountPercent:0}],commercialPriceOwner:"bruna"};
 assert.equal(commercialDiscountLimit(employees,"BRUNA"),5);assert.equal(commercialDiscountLimit(employees,"Outro"),10);
 const catalog=[{id:"P1",cost:50}];assert.equal(budgetApprovalRequirement(budget,catalog,5).required,true);assert.equal(budgetApprovalRequirement(budget,catalog,20).required,false);
 assert.equal(budgetApprovalRequirement(budget,[{id:"P1",cost:95}],100).knownLoss,true);assert.equal(validDiscountLimit(-1),false);assert.equal(validDiscountLimit(0),true);
 const risk=budgetApprovalRequirement(budget,catalog,5),approved={sourceModule:"Orçamentos",sourceId:"ORC1",status:"Aprovado",decidedBy:"gestor",controlFingerprint:risk.fingerprint};
 assert.equal(validBudgetConversionApproval(budget,catalog,[approved],5),true);assert.equal(validBudgetConversionApproval(budget,catalog,[approved],3),false);
 const base={customers:[],serviceOrders:[],moduleRecords:{Funcionários:[{id:"E",name:"Bruna",employeeUsername:"bruna",employeeDiscountLimitPercent:5,status:"Ativo"}]}};
 const modified=structuredClone(base);modified.moduleRecords.Funcionários[0].employeeDiscountLimitPercent=20;
 assert.throws(()=>prepareOperationalState(base,modified,{username:"bruna",can:p=>p==="configuracoes.editar"}),error=>error.status===403);
});
