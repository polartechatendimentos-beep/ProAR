import test from "node:test";
import assert from "node:assert/strict";
import { purchaseHasStockLink, saleHasFinanceLink } from "../lib/operational-links.ts";
import { runProarTestLab } from "../lib/test-lab.ts";
import { deriveWorkflowSuggestions } from "../lib/workflow-automation.ts";
import { deriveOperationalActions } from "../lib/action-center.ts";

const cashSale = { id: "VEN-PDV-1", name: "Venda • Consumidor final", status: "Pedido confirmado", category: "Venda PDV", value: 17.25, paymentMethod: "PIX", pdvPayments: [{ method: "PIX", amount: 17.25 }] };
const termSale = { id: "VEN-PDV-2", name: "Venda • Cliente", status: "Pedido confirmado", category: "Venda PDV", value: 100, paymentMethod: "A prazo", pdvPayments: [{ method: "A prazo", amount: 100 }] };
const receivedPurchase = { id: "COM-1", name: "Compra NF-e", status: "Recebida", purchaseItems: [{ id: "I-1", productId: "P-1", quantity: 2, kind: "Produto" }] };

test("venda paga à vista no PDV não precisa de título financeiro", () => {
  assert.equal(saleHasFinanceLink(cashSale, {}), true);
});

test("venda a prazo só fica vinculada quando o título dela existe no Financeiro", () => {
  assert.equal(saleHasFinanceLink(termSale, {}), false);
  assert.equal(saleHasFinanceLink(termSale, { Financeiro: [{ id: "FIN-PDV-TERM-VEN-PDV-2-1", saleId: "VEN-PDV-2" }] }), true);
});

test("venda sem forma de pagamento nem título continua como pendência", () => {
  assert.equal(saleHasFinanceLink({ id: "VEN-X", status: "Pedido confirmado" }, {}), false);
});

test("compra recebida é vinculada pelo livro de estoque", () => {
  assert.equal(purchaseHasStockLink(receivedPurchase, {}), false);
  assert.equal(purchaseHasStockLink(receivedPurchase, { "Livro de estoque": [{ id: "PUR-COM-1-REC-1-I-1", purchaseId: "COM-1" }] }), true);
  assert.equal(purchaseHasStockLink({ ...receivedPurchase, receiptHistory: [{ id: "REC-1", items: [{ itemId: "I-1", quantity: 2 }] }] }, {}), true);
});

test("compra só de serviço não precisa de entrada de estoque", () => {
  assert.equal(purchaseHasStockLink({ id: "COM-2", status: "Recebida", purchaseItems: [{ id: "I-1", kind: "Serviço" }] }, {}), true);
});

test("Test Lab, sugestões e Central de pendências usam os vínculos reais", () => {
  const modules = { Vendas: [cashSale], Compras: [receivedPurchase], "Livro de estoque": [{ id: "PUR-COM-1-REC-1-I-1", purchaseId: "COM-1" }] };
  const scenarios = runProarTestLab({ customers: [], serviceOrders: [], moduleRecords: modules });
  assert.equal(scenarios.find(item => item.id === "sale-finance").status, "pass");
  assert.equal(scenarios.find(item => item.id === "purchase-stock").status, "pass");
  assert.equal(deriveWorkflowSuggestions([], modules).length, 0);
  const actions = deriveOperationalActions([], modules, new Date("2026-12-17T12:00:00-03:00"));
  assert.ok(!actions.some(item => item.id.startsWith("wf-")));
});

console.log("operational-links.test.mjs: ok");
