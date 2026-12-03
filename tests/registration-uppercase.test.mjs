import test from "node:test";
import assert from "node:assert/strict";
import { uppercaseRegistrationText, findUniqueRegistrationName } from "../lib/registration-uppercase.ts";
import { prepareOperationalState } from "../lib/operational-ledger.ts";

const actor = { username: "fixture", can: () => true };
const customer = { id: "C1", name: "João da Silva", legalName: "João da Silva Ltda.", tradeName: "João & Filhos", contact: "Ana Luísa", email: "Atendimento@exemplo.com", website: "https://exemplo.com/ArquivoAbC", doc: "123", status: "Ativo" };
const product = { id: "P1", name: "Tubo de refrigeração", description: "Cobre flexível, veja https://exemplo.com/FichaAbC", sku: "pc-Ab9", model: "xR-22b", barcode: "123456", value: 100, stockCurrent: 0 };
const state = { customers: [customer], serviceOrders: [], moduleRecords: { Produtos: [product], Serviços: [{ id: "S1", name: "Higienização" }] } };

test("cadastros novos persistem maiúsculas, acentos e preservam identificadores e links", () => {
  const next = prepareOperationalState(null, state, actor);
  assert.deepEqual(next.customers[0], { ...customer, name: "JOÃO DA SILVA", legalName: "JOÃO DA SILVA LTDA.", tradeName: "JOÃO & FILHOS", contact: "ANA LUÍSA" });
  assert.deepEqual(next.moduleRecords.Produtos[0], { ...product, name: "TUBO DE REFRIGERAÇÃO", description: "COBRE FLEXÍVEL, VEJA https://exemplo.com/FichaAbC" });
  assert.deepEqual(next.moduleRecords.Serviços, state.moduleRecords.Serviços);
  assert.equal(uppercaseRegistrationText("  dúvidas: Nome.Exemplo@exemplo.com  "), "DÚVIDAS: Nome.Exemplo@exemplo.com");
  assert.equal(state.customers[0].name, "João da Silva");
});

test("edição normaliza texto alterado sem reescrever cadastros legados em outras operações", () => {
  const edited = structuredClone(state);
  edited.customers[0].name = "Maria das Graças";
  edited.moduleRecords.Produtos[0].value = 110;
  const next = prepareOperationalState(state, edited, actor);
  assert.equal(next.customers[0].name, "MARIA DAS GRAÇAS");
  assert.equal(next.customers[0].legalName, customer.legalName);
  assert.equal(next.moduleRecords.Produtos[0].name, product.name);
  assert.equal(next.moduleRecords.Produtos[0].description, product.description);
});

test("vínculo legado tolera mudança de caixa, mas não escolhe entre homônimos", () => {
  assert.equal(findUniqueRegistrationName([{ ...customer, name: "JOÃO DA SILVA" }], "João da Silva")?.id, "C1");
  assert.equal(findUniqueRegistrationName([customer, { ...customer, id: "C2" }], "JOÃO DA SILVA"), undefined);
});
