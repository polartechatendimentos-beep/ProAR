import test from "node:test";
import assert from "node:assert/strict";
import {filterSaleHistory, confirmedSale} from "../lib/pdv-sale-history.ts";

test("histórico combina cliente, unidade e venda com o filtro de situação", () => {
  const rows = [
    {id:"V-01", client:"Clínica São José", unit:"Recepção", status:"Pedido confirmado"},
    {id:"V-02", client:"Clínica São José", unit:"Recepção", status:"Aguardando confirmação"},
    {id:"V-03", client:"Outra unidade"}
  ];
  assert.deepEqual(filterSaleHistory(rows,"recepcao  jose V-01","Todos"), [rows[0]]);
  assert.deepEqual(filterSaleHistory(rows,"sao","Aguardando confirmação"), [rows[1]]);
  assert.deepEqual(filterSaleHistory(rows,"","Sem situação"), [rows[2]]);
  assert.equal(filterSaleHistory(rows,"clinica","Todos").filter(row => confirmedSale(row.status)).length, 1);
});
test("indicador de confirmados distingue conclusão, análise e cancelamento", () => {
  for (const status of ["Pedido confirmado","Faturado","Concluída"]) assert.equal(confirmedSale(status), true);
  for (const status of ["Pronto para faturar","Não confirmado","Reprovado","Aguardando confirmação","Cancelada",undefined]) assert.equal(confirmedSale(status), false);
});
