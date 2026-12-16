// Item 98: margem por OS — preço cobrado menos material (custo médio do produto), deslocamento e outros custos lançados.
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;
export type OrderMarginRow = { id: string; client: string; service: string; date: string; revenue: number; materials: number; otherCosts: number; profit: number; margin: number | null; missingCost: boolean };

export function orderMargin(order: R, productsById: Map<string, R>, receivables: Map<string, number> = new Map()): OrderMarginRow {
  const items = Array.isArray(order.catalogItems) ? order.catalogItems as R[] : [];
  const itemsRevenue = items.reduce((sum, item) => sum + n(item.price) * (n(item.quantity) || 1), 0);
  const revenue = n(order.total) || n(order.nfseValue) || itemsRevenue || receivables.get(String(order.id ?? "")) || 0;
  let missingCost = false;
  const materials = items.reduce((sum, item) => {
    const product = productsById.get(String(item.id ?? item.productId ?? ""));
    if (!product || String(product.kind ?? "Produto") === "Serviço") return sum;
    const cost = n(product.averageCost) || n(product.cost);
    if (!cost) missingCost = true;
    return sum + cost * (n(item.quantity) || 1);
  }, 0) + n(order.materialCost);
  const otherCosts = n(order.travelCost) + n(order.otherCosts) + n(order.laborCost) + n(order.commission);
  const profit = revenue - materials - otherCosts;
  return { id: String(order.id ?? ""), client: String(order.client ?? ""), service: String(order.service ?? ""), date: String(order.date ?? ""), revenue, materials, otherCosts, profit, margin: revenue > 0 ? Math.round(profit / revenue * 1000) / 10 : null, missingCost };
}

/** OS concluídas no período, da menor para a maior margem. */
export function orderMarginReport(orders: R[], products: R[], sinceIso: string, financial: R[] = []) {
  const receivables = new Map<string, number>();
  for (const row of financial) if (row.serviceOrderId && !/cancelad|estornad/i.test(String(row.status ?? ""))) receivables.set(String(row.serviceOrderId), (receivables.get(String(row.serviceOrderId)) || 0) + n(row.value));
  const byId = new Map(products.map(product => [String(product.id ?? ""), product]));
  const rows = orders.filter(order => /conclu/i.test(String(order.status ?? "")) && String(order.date ?? "") >= sinceIso).map(order => orderMargin(order, byId, receivables)).filter(row => row.revenue > 0);
  const revenue = rows.reduce((s, r) => s + r.revenue, 0), profit = rows.reduce((s, r) => s + r.profit, 0);
  return { rows: rows.sort((a, b) => (a.margin ?? 0) - (b.margin ?? 0)), revenue, profit, margin: revenue > 0 ? Math.round(profit / revenue * 1000) / 10 : null };
}

/** Item 374: lucro por cliente no período (soma das OS concluídas). */
export function customerProfitRanking(orders: R[], products: R[], sinceIso: string, financial: R[] = [], limit = 10) {
  const report = orderMarginReport(orders, products, sinceIso, financial);
  const byClient = new Map<string, { client: string; revenue: number; profit: number; orders: number }>();
  for (const row of report.rows) {
    const item = byClient.get(row.client) ?? { client: row.client, revenue: 0, profit: 0, orders: 0 };
    item.revenue += row.revenue; item.profit += row.profit; item.orders += 1;
    byClient.set(row.client, item);
  }
  return [...byClient.values()].map(item => ({ ...item, margin: item.revenue > 0 ? Math.round(item.profit / item.revenue * 1000) / 10 : null })).sort((a, b) => b.profit - a.profit).slice(0, limit);
}
