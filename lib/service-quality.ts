// Itens 378 (retrabalho por técnico e tipo), 393 (uso de gás refrigerante) e 394 (mapa de calor dos chamados).
import { parseDay } from "./service-indicators.ts";
type R = Record<string, unknown>;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const done = (o: R) => /conclu/i.test(String(o.status ?? ""));
const cancelled = (o: R) => /cancel/i.test(String(o.status ?? ""));
const customerKey = (o: R) => String(o.customerId || plain(o.client));
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const REWORK = /retorno|garantia|retrabalho|corretiv|reclama|nao resolv|voltou/;

/** OS concluída seguida, em até `windowDays`, por um retorno/garantia/corretiva do mesmo cliente (ou marcada como retorno). */
export function reworkReport(orders: R[], since: string, windowDays = 30) {
  const byCustomer = new Map<string, R[]>();
  for (const o of orders) { if (cancelled(o)) continue; const k = customerKey(o); if (!k) continue; (byCustomer.get(k) || byCustomer.set(k, []).get(k)!).push(o); }
  const tech = new Map<string, { done: number; rework: number }>(), type = new Map<string, { done: number; rework: number }>();
  const cases: { orderId: string; followUpId: string; tech: string; service: string; days: number }[] = [];
  for (const o of orders) {
    const date = String(o.date || "").slice(0, 10);
    if (!done(o) || !date || date < since) continue;
    const t = String(o.tech || "Sem técnico").trim() || "Sem técnico", s = String(o.serviceType || o.service || "Sem tipo").trim().slice(0, 50) || "Sem tipo";
    const follow = (byCustomer.get(customerKey(o)) || []).filter(other => other !== o && String(other.date || "") > date && dayDiff(date, String(other.date).slice(0, 10)) <= windowDays && (other.returnOf === o.id || REWORK.test(plain(`${other.service} ${other.serviceType}`)))).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    for (const [map, key] of [[tech, t], [type, s]] as const) { const row = map.get(key) || { done: 0, rework: 0 }; row.done++; if (follow) row.rework++; map.set(key, row); }
    if (follow) cases.push({ orderId: String(o.id), followUpId: String(follow.id), tech: t, service: s, days: dayDiff(date, String(follow.date).slice(0, 10)) });
  }
  const rows = (map: Map<string, { done: number; rework: number }>) => [...map].map(([name, v]) => ({ name, ...v, rate: Math.round(v.rework / v.done * 100) })).sort((a, b) => b.rework - a.rework || b.done - a.done);
  return { byTech: rows(tech), byType: rows(type), cases };
}

const GAS = /\b(gas|r-?410a?|r-?22|r-?32|r-?134a?|r-?404a?|refrigerante)\b/;
/** Quantidade de gás lançada nas OS concluídas, por mês e por tipo de gás. */
export function refrigerantUsage(orders: R[], since: string) {
  const months = new Map<string, Map<string, number>>();
  for (const o of orders) {
    const date = String(o.date || "").slice(0, 10);
    if (!done(o) || !date || date < since) continue;
    for (const item of Array.isArray(o.catalogItems) ? o.catalogItems as R[] : []) {
      const name = plain(item.name);
      if (item.kind === "Serviço" || !GAS.test(name)) continue;
      const qty = Number(item.quantity); if (!(qty > 0)) continue;
      const label = (name.match(/r-?\d+[a-z]?/)?.[0] || "gás").toUpperCase().replace(/^R(?!-)/, "R-");
      const month = date.slice(0, 7), m = months.get(month) || new Map<string, number>();
      m.set(label, Math.round(((m.get(label) || 0) + qty) * 1000) / 1000); months.set(month, m);
    }
  }
  return [...months].sort((a, b) => b[0].localeCompare(a[0])).map(([month, m]) => ({ month, items: [...m].map(([gas, quantity]) => ({ gas, quantity })).sort((a, b) => b.quantity - a.quantity) }));
}

/** Chamados abertos por dia da semana (0=dom) e faixa de horário, pela data/hora de abertura. */
export function requestHeatmap(orders: R[], since: string) {
  const bands = ["00–08", "08–10", "10–12", "12–14", "14–16", "16–18", "18–24"];
  const grid = Array.from({ length: 7 }, () => bands.map(() => 0));
  let total = 0;
  for (const o of orders) {
    const raw = String(o.createdAt ?? "");
    const day = parseDay(raw); if (!day || day < since) continue;
    const time = raw.match(/[T ,]\s*(\d{2}):(\d{2})/);
    if (!time) continue;
    // createdAt ISO está em UTC; o formato brasileiro já vem no horário local.
    let hour = Number(time[1]); let weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (/^\d{4}-/.test(raw) && /Z|[+-]\d{2}:?\d{2}$/.test(raw)) { const local = new Date(Date.parse(raw) - 3 * 3_600_000); hour = local.getUTCHours(); weekday = local.getUTCDay(); }
    const band = hour < 8 ? 0 : hour < 10 ? 1 : hour < 12 ? 2 : hour < 14 ? 3 : hour < 16 ? 4 : hour < 18 ? 5 : 6;
    grid[weekday][band]++; total++;
  }
  return { bands, grid, total, max: Math.max(0, ...grid.flat()) };
}
