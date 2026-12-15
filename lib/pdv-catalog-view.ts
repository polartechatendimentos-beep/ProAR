// PDV com busca primeiro: sem busca, mostra só os itens mais vendidos
// (até `limit`) e deixa o catálogo completo atrás de "Ver todos".

type CatalogItem = { id: string; name: string };
type SaleRecord = { status?: unknown; purchaseItems?: unknown };

function saleLines(raw: unknown): { id?: unknown; productId?: unknown; quantity?: unknown }[] {
  if (Array.isArray(raw)) return raw as { id?: unknown }[];
  if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
}

/** Quantas vendas (não canceladas) contêm cada item. */
export function pdvSalesFrequency(sales: SaleRecord[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const sale of sales || []) {
    if (/cancelad|estornad/i.test(String(sale.status || ""))) continue;
    const seen = new Set<string>();
    for (const line of saleLines(sale.purchaseItems)) {
      const id = String(line.productId || line.id || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return counts;
}

/** Itens de acesso rápido: mais vendidos primeiro, completando com o catálogo em ordem alfabética. */
export function pdvQuickPicks<T extends CatalogItem>(catalog: T[], sales: SaleRecord[], limit = 12): T[] {
  const counts = pdvSalesFrequency(sales);
  return [...catalog]
    .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || a.name.localeCompare(b.name, "pt-BR"))
    .slice(0, limit);
}

/** O que a grade do PDV deve mostrar agora. */
export function pdvVisibleCatalog<T extends CatalogItem>(input: { filtered: T[]; quickPicks: T[]; search: string; category: string; showAll: boolean }): { items: T[]; collapsed: boolean } {
  const browsing = !input.search.trim() && input.category === "Todos" && !input.showAll;
  if (!browsing) return { items: input.filtered, collapsed: false };
  const allowed = new Set(input.filtered.map(item => item.id));
  const items = input.quickPicks.filter(item => allowed.has(item.id));
  return { items, collapsed: items.length < input.filtered.length };
}
