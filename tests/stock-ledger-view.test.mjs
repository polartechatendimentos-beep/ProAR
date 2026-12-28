import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filterStockLedger, stockLedgerKinds, stockMovementTone, stockOverview } from "../lib/stock-ledger-view.ts";

const now = new Date("2026-12-28T15:00:00Z");
const products = [
  { id: "P1", name: "Gás R-410A", stockCurrent: 2, stockMin: 5 },
  { id: "P2", name: "Tubo de cobre 1/4", stockCurrent: 40, stockMin: 10 },
  { id: "P3", name: "Fita PVC", stockCurrent: 0, stockMin: 0 },
  { id: "P4", name: "Item inativo", stockCurrent: 0, stockMin: 3, status: "Inativo" },
];
const ledger = [
  { id: "M1", productId: "P1", quantity: 10, kind: "Abertura", createdAt: "2026-11-01T10:00:00Z", user: "admin" },
  { id: "M2", productId: "P2", quantity: 5, kind: "Entrada", createdAt: "2026-12-20T10:00:00Z", user: "admin", reason: "Compra 123" },
  { id: "M3", productId: "P1", quantity: -8, kind: "Saída", createdAt: "2026-12-27T13:00:00Z", user: "tiago", reason: "OS-000045" },
  { id: "M4", productId: "P2", quantity: 0, transferQuantity: 3, kind: "Transferência", createdAt: "2026-12-28T09:00:00Z", user: "admin", destinationName: "Veículo ABC1D23" },
];

test("resumo conta itens ativos, abaixo do mínimo e movimentos do mês", () => {
  const overview = stockOverview(products, ledger, now);
  assert.equal(overview.items, 3);
  assert.equal(overview.belowMinimum, 1);
  assert.deepEqual(overview.belowMinimumNames, ["Gás R-410A"]);
  assert.equal(overview.movementsThisMonth, 3);
});

test("livro de estoque vem do mais novo para o mais antigo e filtra por busca, tipo e período", () => {
  assert.deepEqual(filterStockLedger(ledger, products, { query: "", kind: "", period: "Tudo", now }).map(row => row.id), ["M4", "M3", "M2", "M1"]);
  assert.deepEqual(filterStockLedger(ledger, products, { query: "gas r-410", kind: "", period: "Tudo", now }).map(row => row.id), ["M3", "M1"]);
  assert.deepEqual(filterStockLedger(ledger, products, { query: "abc1d23", kind: "", period: "Tudo", now }).map(row => row.id), ["M4"]);
  assert.deepEqual(filterStockLedger(ledger, products, { query: "", kind: "Saída", period: "Tudo", now }).map(row => row.id), ["M3"]);
  assert.deepEqual(filterStockLedger(ledger, products, { query: "", kind: "", period: "7 dias", now }).map(row => row.id), ["M4", "M3"]);
  assert.deepEqual(filterStockLedger(ledger, products, { query: "", kind: "", period: "Este mês", now }).map(row => row.id), ["M4", "M3", "M2"]);
  assert.equal(ledger[0].id, "M1", "não altera a ordem original do livro");
});

test("tipos e cores dos movimentos", () => {
  assert.deepEqual(stockLedgerKinds(ledger), ["Abertura", "Entrada", "Saída", "Transferência"]);
  assert.equal(stockMovementTone("Entrada"), "emerald");
  assert.equal(stockMovementTone("Saída"), "amber");
  assert.equal(stockMovementTone("Transferência"), "cyan");
  assert.equal(stockMovementTone("Ajuste"), "violet");
});

test("tela de Estoque põe movimentação e livro antes dos indicadores recolhidos; Compras segue igual", () => {
  const src = readFileSync(new URL("../components/InventoryOperations.tsx", import.meta.url), "utf8");
  const estoque = src.slice(src.indexOf('if(mode==="Compras")'));
  const at = (needle) => estoque.indexOf(needle);
  assert.ok(at('className="stock-overview"') > 0);
  assert.ok(at('className="stock-movement"') < at('className="stock-ledger"'));
  assert.ok(at('className="stock-ledger"') < at('<details className="stock-management">'));
  assert.match(estoque, /<details className="stock-management"><summary><span>Indicadores e planejamento/);
  assert.match(src, /if\(mode==="Compras"\)return <section className="panel erp-card">\{readinessPanel\}\{movementForm\}<\/section>;/);
  assert.match(src, /aria-label="Buscar no livro de estoque"/);
  assert.match(src, /ledgerRows\.slice\(0,ledgerLimit\)/);
});
