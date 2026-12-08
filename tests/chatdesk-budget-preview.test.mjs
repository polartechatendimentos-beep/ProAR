import assert from "node:assert/strict";
import { test } from "node:test";
import { chatBudgetPreviews } from "../lib/chatdesk-actions.ts";

const phone = "5517999990000";
function fixture() {
  const revision = {
    id: "ORC-002", customerId: "C1", reference: "Revisão 2", status: "Enviado",
    value: 2500, endDate: "2026-12-20", paymentMethod: "À vista",
    purchaseItems: [
      { description: "Instalação sala", quantity: 2, unitOfMeasure: "aparelho", unitValue: 500, priceRule: "Tabela comercial" },
      { description: "Instalação recepção", quantity: 1, unitValue: 800 },
      { description: "Instalação arquivo", quantity: 1, unitValue: 700 },
    ],
    paymentInstallments: Array.from({length: 10}, () => ({value: 277.5})),
  };
  return {
    customers: [{id:"C1", phone}], moduleRecords: {"Orçamentos":[
      {...revision, id:"ORC-001", status:"Substituído", reference:"Revisão 1"},
      {...revision, id:"ORC-003", customerId:"C2"},
      revision,
    ]},
    serviceOrders: [
      {id:"OS-1", customerId:"C1", sourceBudgetId:"ORC-002"},
      {id:"OS-2", customerId:"C2", sourceBudgetId:"ORC-002"},
      {id:"OS-3", customerId:"C1", sourceBudgetId:"ORC-001"},
    ],
  };
}

test("a prévia preserva escopo, revisão e as duas condições financeiras gravadas", () => {
  const result=chatBudgetPreviews(fixture(),phone);
  assert.equal(result.length,1);
  const [budget]=result;
  assert.equal(budget.id,"ORC-002");
  assert.equal(budget.reference,"Revisão 2");
  assert.equal(budget.validUntil,"2026-12-20");
  assert.equal(budget.paymentMethod,"À vista");
  assert.equal(budget.total,2500);
  assert.equal(budget.scope.length,3);
  assert.equal(budget.scope.reduce((sum,line)=>sum+(line.quantity||0),0),4);
  assert.deepEqual(budget.scope[0],{description:"Instalação sala",quantity:2,unit:"aparelho",unitValue:500,priceRule:"Tabela comercial"});
  assert.equal(budget.scope[1].unit,"");
  assert.deepEqual(budget.installments,Array(10).fill(27750));
  assert.equal(budget.installments.reduce((sum,line)=>sum+line,0),277500);
});

test("o identificador de origem só expõe OS do mesmo cliente quando autorizadas", () => {
  assert.deepEqual(chatBudgetPreviews(fixture(),phone,true)[0].orderIds,["OS-1"]);
  assert.deepEqual(chatBudgetPreviews(fixture(),phone,false)[0].orderIds,[]);
  const state=fixture();
  state.customers.push({id:"C9",phone});
  assert.deepEqual(chatBudgetPreviews(state,phone,true),[]);
});
