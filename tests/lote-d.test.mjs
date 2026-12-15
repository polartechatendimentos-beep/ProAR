import test from "node:test";
import assert from "node:assert/strict";
import { fiscalCertificateAction } from "../lib/action-center.ts";
import { pinnedModulesForRole, sidebarPinned, sidebarShowAll } from "../lib/sidebar-favorites.ts";
import { pdvQuickPicks, pdvSalesFrequency, pdvVisibleCatalog } from "../lib/pdv-catalog-view.ts";

const now = new Date("2026-12-15T12:00:00Z");
const inDays = d => new Date(now.getTime() + d * 86400000).toISOString();

test("certificado A1: sem alerta antes de 30 dias, aviso até 8, crítico nos últimos 7 e quando vencido", () => {
  assert.equal(fiscalCertificateAction({ validTo: inDays(158) }, now), null);
  assert.equal(fiscalCertificateAction(null, now), null);
  assert.equal(fiscalCertificateAction({ validTo: "lixo" }, now), null);
  const warn = fiscalCertificateAction({ validTo: inDays(30) }, now);
  assert.equal(warn.tone, "amber"); assert.equal(warn.priority, 2); assert.match(warn.title, /30 dias/);
  const crit = fiscalCertificateAction({ validTo: inDays(5) }, now);
  assert.equal(crit.tone, "red"); assert.equal(crit.category, "Fiscal");
  assert.match(fiscalCertificateAction({ validTo: inDays(1) }, now).title, /1 dia$/);
  assert.match(fiscalCertificateAction({ validTo: inDays(-2) }, now).title, /vencido/);
});

test("menu por perfil: fixos por função, respeitando permissões e completando até 6", () => {
  assert.deepEqual(pinnedModulesForRole("Técnico de Campo").slice(0, 3), ["Painel inicial", "Agenda", "Ordens de serviço"]);
  assert.ok(pinnedModulesForRole("Financeiro").includes("Fiscal"));
  assert.ok(pinnedModulesForRole("Administrador").includes("Central de pendências"));
  const all = ["Painel inicial", "Agenda", "Ordens de serviço", "Clientes", "Equipamentos", "PMOC e conformidade", "Estoque", "Obras"];
  const pinned = sidebarPinned("Técnico de Campo", all, name => name !== "Estoque");
  assert.equal(pinned.length, 6); assert.ok(!pinned.includes("Estoque")); assert.ok(pinned.includes("Clientes"));
  assert.equal(sidebarShowAll(false, "Agenda", pinned), false);
  assert.equal(sidebarShowAll(false, "Obras", pinned), true);
  assert.equal(sidebarShowAll(true, "Agenda", pinned), true);
});

test("PDV: mais vendidos primeiro, catálogo completo só com busca, categoria ou 'ver todos'", () => {
  const catalog = [{ id: "A", name: "Zeta" }, { id: "B", name: "Alfa" }, { id: "C", name: "Beta" }, { id: "D", name: "Gama" }];
  const sales = [
    { status: "Pedido confirmado", purchaseItems: JSON.stringify([{ id: "C", quantity: 1 }, { id: "C", quantity: 2 }]) },
    { status: "Pedido confirmado", purchaseItems: [{ productId: "C" }, { productId: "A" }] },
    { status: "Cancelada", purchaseItems: [{ id: "D" }] },
    { purchaseItems: "inválido" },
  ];
  const freq = pdvSalesFrequency(sales);
  assert.equal(freq.get("C"), 2); assert.equal(freq.get("A"), 1); assert.equal(freq.get("D"), undefined);
  const picks = pdvQuickPicks(catalog, sales, 3);
  assert.deepEqual(picks.map(i => i.id), ["C", "A", "B"]);
  const browse = pdvVisibleCatalog({ filtered: catalog, quickPicks: picks, search: "", category: "Todos", showAll: false });
  assert.equal(browse.items.length, 3); assert.equal(browse.collapsed, true);
  assert.equal(pdvVisibleCatalog({ filtered: catalog, quickPicks: picks, search: "ga", category: "Todos", showAll: false }).items.length, 4);
  assert.equal(pdvVisibleCatalog({ filtered: catalog.slice(0, 2), quickPicks: picks, search: "", category: "Produtos", showAll: false }).collapsed, false);
  assert.equal(pdvVisibleCatalog({ filtered: catalog, quickPicks: picks, search: "", category: "Todos", showAll: true }).items.length, 4);
});
