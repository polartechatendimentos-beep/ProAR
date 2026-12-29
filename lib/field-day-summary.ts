// Itens 163 (resumo do dia do técnico) e 168 (últimas OS do cliente antes de chegar).
type Order = { id: string; client?: string; customerHistoryGroup?:string; unit?:string; address?: string; service?: string; status?: string; date?: string; time?: string; tech?: string; diagnosis?: string; executedService?: string; appliedMaterials?: { name: string; quantity: number }[]; appliedServices?: { name: string; quantity: number }[] };
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const done = (status: unknown) => /conclu|finaliz/.test(plain(status));
const cancelled = (status: unknown) => /cancel/.test(plain(status));

/** Histórico somente do cliente identificado: grupos autorizados são comparados exatamente, nunca por nome isolado. */
export function customerHistory<T extends Order>(orders: T[], current: Order, limit = 5): T[] {
  const clientId = String(current.customerHistoryGroup||"").trim(), address = plain(current.address), unit=plain(current.unit);
  if (!clientId) return [];
  const sameLocation=(order:Order)=>Boolean(unit&&plain(order.unit)===unit||address&&plain(order.address)===address);
  return orders
    .filter(order => order.id !== current.id && String(order.customerHistoryGroup||"").trim() === clientId && !cancelled(order.status) && String(order.date || "") <= String(current.date || "9999"))
    .sort((a, b) => Number(sameLocation(b)) - Number(sameLocation(a)) || String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, limit);
}

/** Fechamento do dia: OS concluídas e pendentes de hoje, materiais e serviços aplicados. */
export function dayClosingSummary(orders: Order[], today: string) {
  const todays = orders.filter(order => String(order.date || "").slice(0, 10) === today && !cancelled(order.status));
  const concluded = todays.filter(order => done(order.status));
  const sum = (key: "appliedMaterials" | "appliedServices") => {
    const map = new Map<string, number>();
    for (const order of concluded) for (const item of order[key] || []) {
      const name = String(item?.name || "").trim(), quantity = Number(item?.quantity);
      if (name && Number.isFinite(quantity) && quantity > 0) map.set(name, (map.get(name) || 0) + quantity);
    }
    return [...map.entries()].map(([name, quantity]) => ({ name, quantity: Math.round(quantity * 100) / 100 })).sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "pt-BR"));
  };
  return { total: todays.length, concluded: concluded.length, pending: todays.filter(order => !done(order.status)).map(order => order.id), materials: sum("appliedMaterials"), services: sum("appliedServices") };
}
