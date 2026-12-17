import { PDV_TERM_METHOD, pdvMethods, summarizePdvPayments } from "./pdv-payments.ts";

type RecordLike = Record<string, unknown>;
type Modules = Record<string, RecordLike[] | undefined>;

function rows(value: unknown): RecordLike[] { return Array.isArray(value) ? value as RecordLike[] : []; }
function text(value: unknown) { return String(value ?? "").trim(); }
function referencesRecord(row: RecordLike, key: string, id: string) {
  return text(row[key]) === id || text(row.sourceId) === id || text(row.originKey) === id;
}

const nonStockKinds = new Set(["Serviço", "Custo adicional"]);
const immediatePdvMethods = new Set<string>(pdvMethods.filter(method => method !== PDV_TERM_METHOD));

/** A compra tem rastreio de estoque quando o livro de estoque registra a entrada dela. */
export function purchaseHasStockLink(purchase: RecordLike, modules: Modules) {
  const id = text(purchase.id);
  if (text(purchase.stockMovementId)) return true;
  if (!id) return false;
  const movements = [...rows(modules["Livro de estoque"]), ...rows(modules.Estoque)];
  if (movements.some(row => referencesRecord(row, "purchaseId", id))) return true;
  if (rows(purchase.receiptHistory).some(receipt => rows(receipt.items).length > 0)) return true;
  const items = rows(purchase.purchaseItems);
  return items.length > 0 && items.every(item => nonStockKinds.has(text(item.kind)));
}

/** A venda tem vínculo financeiro quando há título dela no Financeiro ou quando foi paga à vista no caixa do PDV. */
export function saleHasFinanceLink(sale: RecordLike, modules: Modules) {
  const id = text(sale.id);
  if (text(sale.financialRecordId)) return true;
  if (!id) return false;
  const ledger = [...rows(modules.Financeiro), ...rows(modules["Razão financeiro"])];
  if (ledger.some(row => referencesRecord(row, "saleId", id))) return true;
  if (text(sale.paymentMethod) === PDV_TERM_METHOD) return false;
  if (Array.isArray(sale.pdvPayments) && sale.pdvPayments.length) {
    const breakdown = summarizePdvPayments(sale.pdvPayments, Number(sale.value ?? 0));
    return breakdown.complete && breakdown.deferred <= 0;
  }
  return text(sale.category) === "Venda PDV" || immediatePdvMethods.has(text(sale.paymentMethod));
}
