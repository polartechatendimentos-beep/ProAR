import test from "node:test";
import assert from "node:assert/strict";
import { chatdeskCatalog, commercialContractContext, contractCatalog } from "../lib/chatdesk-commercial-context.ts";

const phone = "5517999990000";
const now = new Date("2026-12-11T01:00:00Z");
const contract = {
  id: "CER1", certameCustomerId: "C1", structureId: "U1", contractNumber: "01/2026",
  status: "Em vigência", date: "2026-01-01", endDate: "2026-12-10",
  certameItems: [
    {id: "I1", certameId: "CER1", code: "S1", description: "Higienização contratada", unit: "aparelho", unitValue: 90},
    {id: "I2", certameId: "CER1", description: "Higienização sem preço válido", unit: "aparelho", unitValue: "90"},
    {id: "I3", certameId: "OTHER", description: "Higienização de outro contrato", unit: "aparelho", unitValue: 30},
  ],
};
const state = {
  customers: [{id: "C1", phone}, {id: "C2", phone: "5517999990001"}],
  serviceOrders: [],
  moduleRecords: {
    "Unidades e setores": [
      {id: "U1", name: "UBS fictícia", customerId: "C1", hierarchyLevel: "Unidade"},
      {id: "U2", name: "Escola fictícia", customerId: "C1", hierarchyLevel: "Unidade"},
      {id: "U3", name: "Cliente 2", customerId: "C2", hierarchyLevel: "Unidade"},
    ],
    Certames: [
      contract, {...contract, id: "CER2", unitId: "U2"}, {...contract, id: "CER3", certameCustomerId: "C2"},
      {...contract, id: "CER4", endDate: "2026-12-09"}, {...contract, id: "CER5", status: "Suspenso"},
    ],
    Serviços: [
      {id: "S1", name: "Higienização", value: 180, unitOfMeasure: "aparelho"},
      {id: "S2", name: "Higienização especial", value: 350, unitOfMeasure: "aparelho"},
    ],
  },
};

test("a cotação usa somente a unidade do cliente e contratos vigentes no dia de Brasília", () => {
  assert.deepEqual(commercialContractContext(state, phone, "U1", now).contracts.map(x => x.id), ["CER1"]);
  assert.deepEqual(commercialContractContext(state, phone, "U2", now).contracts.map(x => x.id), ["CER2"]);
  assert.equal(commercialContractContext(state, phone, "U3", now).unit, undefined);
  assert.equal(commercialContractContext(state, phone, "U1", new Date("2026-12-11T03:00:00Z")).contracts.length, 0);
  assert.equal(commercialContractContext({...state, customers: [...state.customers, {id: "C3", phone}]}, phone, "U1", now).units.length, 0);
});

test("o preço contratual substitui o padrão e itens fora da tabela ficam sem valor para cotar", () => {
  const standard = chatdeskCatalog(state, "higienizacao", 2, ["Serviços"]);
  const results = contractCatalog(contract, "higienizacao", 2, standard);
  assert.deepEqual(results.map(x => [x.id, x.unitPrice, x.total, x.contractStatus]), [
    ["I1", 90, 180, "covered"], ["I2", null, null, "invalid"], ["S2", null, null, "outside"],
  ]);
  assert.equal(standard[0].unitPrice, 180);
});
