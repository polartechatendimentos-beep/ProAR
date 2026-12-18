import test from "node:test";
import assert from "node:assert/strict";
import { tomorrowVisits, visitConfirmationMessage, pmocContractsExpiring, installationsWithoutMaintenance } from "../lib/commercial-opportunities.ts";

test("visitas de amanhã e mensagem de confirmação", () => {
  const list = tomorrowVisits([{ id: "1", date: "2026-12-17", time: "14:00", status: "Agendada", client: "A", service: "Limpeza" }, { id: "2", date: "2026-12-17", time: "08:00", status: "Agendada", client: "B" }, { id: "3", date: "2026-12-17", status: "Cancelada" }, { id: "4", date: "2026-12-18", status: "Agendada" }], "2026-12-16");
  assert.deepEqual(list.map(o => o.id), ["2", "1"]);
  assert.match(visitConfirmationMessage({ date: "2026-12-17", time: "14:00", service: "Limpeza de split", address: "Rua X, 10" }), /amanhã, 17\/12\/2026 às 14:00, em Rua X, 10/);
});

test("contratos PMOC a vencer e instalações sem manutenção", () => {
  const plans = [{ id: "P1", client: "Escola", expiresAt: "2027-01-20", status: "Ativo" }, { id: "P2", client: "X", expiresAt: "2027-06-01" }, { id: "P3", client: "Y", expiresAt: "2026-12-01", status: "Inativo" }];
  assert.deepEqual(pmocContractsExpiring(plans, "2026-12-16").map(i => [i.plan.id, i.days]), [["P1", 35]]);
  const orders = [
    { id: "I1", client: "Ana", status: "Concluída", service: "Instalação split 12k", date: "2026-06-10" },
    { id: "I2", client: "Bia", status: "Concluída", service: "Instalação split", date: "2026-05-01" },
    { id: "M2", client: "Bia", status: "Concluída", service: "Limpeza preventiva", date: "2026-11-01" },
    { id: "I3", client: "Escola", status: "Concluída", service: "Instalação", date: "2026-04-01" },
    { id: "I4", client: "Caio", status: "Concluída", service: "Instalação", date: "2026-12-10" },
  ];
  assert.deepEqual(installationsWithoutMaintenance(orders, plans, "2026-12-16").map(i => i.client), ["Ana"]);
});
