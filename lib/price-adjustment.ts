// Itens 218 (reajuste de preços em lote) e 219 (custo pela última compra recebida).
type Rec = { id: string; name?: string; value?: number; cost?: number; status?: string; kind?: string; priceHistory?: PriceChange[]; purchaseItems?: { productId?: string; description?: string; unitValue?: number; quantity?: number }[]; date?: string; receivedAt?: string; updatedAt?: string; createdAt?: string };
export type PriceChange = { at: string; field: "value" | "cost"; from: number; to: number; reason: string };
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Arredonda para centavos; com `ending` (ex.: 0.9) leva para o próximo valor terminado nesses centavos. */
export function adjustPrice(price: number, percent: number, ending?: number) {
  const raw = Math.max(0, n(price) * (1 + n(percent) / 100));
  if (ending === undefined || !(ending >= 0 && ending < 1)) return Math.round(raw * 100) / 100;
  const base = Math.floor(raw);
  const candidate = base + ending;
  return Math.round((candidate + 1e-9 >= raw ? candidate : candidate + 1) * 100) / 100;
}

export function priceAdjustmentPlan<T extends Rec>(records: T[], percent: number, reason: string, now: string, ending?: number) {
  if (!Number.isFinite(percent) || percent === 0 || percent <= -90 || percent > 300) return [];
  return records
    .filter(record => (record.kind === "Produto" || record.kind === "Serviço") && !/inativ|cancel/i.test(record.status || "") && n(record.value) > 0)
    .map(record => {
      const to = adjustPrice(n(record.value), percent, ending);
      const change: PriceChange = { at: now, field: "value", from: n(record.value), to, reason };
      return { before: record, after: { ...record, value: to, priceHistory: [change, ...(record.priceHistory || [])].slice(0, 20) } as T };
    })
    .filter(item => item.after.value !== item.before.value);
}

/** Valor unitário da compra recebida mais recente que tem este produto. */
export function lastPurchaseCost(product: Rec, purchases: Rec[]) {
  const name = plain(product.name);
  let best: { cost: number; date: string; purchaseId: string } | null = null;
  for (const purchase of purchases) {
    if (!/receb/i.test(purchase.status || "")) continue;
    const item = (purchase.purchaseItems || []).find(line => line.productId === product.id || (!line.productId && name && plain(line.description) === name));
    const cost = n(item?.unitValue);
    if (!item || cost <= 0) continue;
    const date = String(purchase.receivedAt || purchase.date || purchase.updatedAt || purchase.createdAt || "");
    if (!best || date > best.date) best = { cost: Math.round(cost * 100) / 100, date, purchaseId: purchase.id };
  }
  return best;
}
