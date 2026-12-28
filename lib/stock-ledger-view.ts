// Visão da tela de Estoque: resumo do topo e filtros rápidos do livro de estoque.
// Só leitura: não altera saldos nem movimentos.
import type { ErpRecord } from "./operational-ledger";

export type StockLedgerPeriod = "Tudo" | "7 dias" | "30 dias" | "Este mês";
export const STOCK_LEDGER_PERIODS: StockLedgerPeriod[] = ["Tudo", "7 dias", "30 dias", "Este mês"];

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const fold = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
const dayOf = (value: unknown) => {
  const text = String(value ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
};
const isoDay = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return parts;
};
const addDays = (day: string, delta: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};

export function stockMovementKind(movement: ErpRecord): string {
  return String(movement.kind || movement.movementType || "Movimento");
}

export function stockOverview(products: ErpRecord[], ledger: ErpRecord[], now: Date) {
  const today = isoDay(now);
  const month = today.slice(0, 7);
  const active = products.filter(product => !/inativ/i.test(String(product.status || "")));
  const belowMinimum = active.filter(product => {
    const minimum = num(product.stockMin ?? product.minimumStock ?? product.minimum);
    return minimum > 0 && num(product.stockCurrent ?? product.stock) < minimum;
  });
  return {
    items: active.length,
    belowMinimum: belowMinimum.length,
    belowMinimumNames: belowMinimum.map(product => String(product.name || product.id)),
    movementsThisMonth: ledger.filter(movement => dayOf(movement.createdAt).slice(0, 7) === month).length,
  };
}

export function stockLedgerKinds(ledger: ErpRecord[]): string[] {
  return [...new Set(ledger.map(stockMovementKind))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function filterStockLedger(ledger: ErpRecord[], products: ErpRecord[], filters: { query: string; kind: string; period: StockLedgerPeriod; now: Date }) {
  const names = new Map(products.map(product => [String(product.id), String(product.name || "")]));
  const today = isoDay(filters.now);
  const since = filters.period === "7 dias" ? addDays(today, -6) : filters.period === "30 dias" ? addDays(today, -29) : filters.period === "Este mês" ? `${today.slice(0, 7)}-01` : "";
  const query = fold(filters.query);
  return ledger
    .map((movement, index) => ({ movement, index }))
    .filter(({ movement }) => !filters.kind || stockMovementKind(movement) === filters.kind)
    .filter(({ movement }) => !since || (dayOf(movement.createdAt) !== "" && dayOf(movement.createdAt) >= since))
    .filter(({ movement }) => !query || fold([names.get(String(movement.productId)), movement.productId, movement.reason, movement.user, movement.sourceName, movement.destinationName, movement.destinationId, movement.sourceId].join(" ")).includes(query))
    .sort((a, b) => String(b.movement.createdAt || "").localeCompare(String(a.movement.createdAt || "")) || b.index - a.index)
    .map(({ movement }) => movement);
}

export function stockMovementTone(kind: string): "emerald" | "amber" | "cyan" | "violet" | "neutral" {
  const text = fold(kind);
  if (/entrada|abertura|recebimento/.test(text)) return "emerald";
  if (/saida|consumo|baixa|perda/.test(text)) return "amber";
  if (/transfer/.test(text)) return "cyan";
  if (/ajuste|inventario/.test(text)) return "violet";
  return "neutral";
}
