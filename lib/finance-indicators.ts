// Itens 236 (ponto de equilíbrio) e 237 (prazo médio de recebimento e de pagamento).
import { monthlyDre } from "./monthly-dre.ts";
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;
const payable = (r: R) => r.transactionType === "Pagar" || (r.transactionType !== "Receber" && /pagar|compra|fornecedor/i.test(`${r.name ?? ""} ${r.category ?? ""}`));
const day = (v: unknown) => { const t = Date.parse(String(v ?? "").slice(0, 10) + "T12:00:00Z"); return Number.isFinite(t) ? t : NaN; };

/** Dias entre a emissão/lançamento do título e cada baixa, ponderado pelo valor baixado nos últimos `days` dias. */
export function averagePaymentTerms(records: R[], now = new Date(), days = 180) {
  const since = now.getTime() - days * 86_400_000;
  const acc = { receive: { days: 0, value: 0, count: 0 }, pay: { days: 0, value: 0, count: 0 } };
  for (const r of records) {
    const issued = day(r.issueDate ?? r.competenceDate ?? r.date ?? r.createdAt);
    if (!Number.isFinite(issued)) continue;
    const reversed = new Set((Array.isArray(r.reversalHistory) ? r.reversalHistory as R[] : []).map(x => String(x.settlementId ?? "")));
    for (const entry of Array.isArray(r.settlementHistory) ? r.settlementHistory as R[] : []) {
      if (reversed.has(String(entry.id ?? ""))) continue;
      const paid = day(entry.paymentDate ?? entry.createdAt), value = n(entry.value ?? entry.principal);
      if (!Number.isFinite(paid) || paid < since || paid > now.getTime() || value <= 0 || paid < issued) continue;
      const bucket = payable(r) ? acc.pay : acc.receive;
      bucket.days += (paid - issued) / 86_400_000 * value; bucket.value += value; bucket.count++;
    }
  }
  const avg = (b: { days: number; value: number; count: number }) => b.value > 0 ? { days: Math.round(b.days / b.value), count: b.count } : null;
  const receive = avg(acc.receive), pay = avg(acc.pay);
  return { receive, pay, gap: receive && pay ? receive.days - pay.days : null };
}

export const VARIABLE_EXPENSE = /compra|materia|produto|mercadoria|comiss|imposto|tribut|frete|combust/i;

/** Ponto de equilíbrio pela média dos últimos meses fechados (regime de caixa). */
export function breakEven(records: R[], now = new Date(), months = 3) {
  const lastClosed = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 12));
  const dre = monthlyDre(records, lastClosed, months);
  const revenue = dre.revenue.reduce((s, v) => s + v, 0) / months;
  let fixed = 0, variable = 0;
  for (const line of dre.lines) {
    if (line.kind !== "Despesa") continue;
    const avg = line.values.reduce((s, v) => s + v, 0) / months;
    if (VARIABLE_EXPENSE.test(line.label)) variable += avg; else fixed += avg;
  }
  const round = (v: number) => Math.round(v * 100) / 100;
  if (revenue <= 0) return { months: dre.months, revenue: 0, fixed: round(fixed), variable: round(variable), variableShare: null, breakEven: null };
  const share = variable / revenue;
  return { months: dre.months, revenue: round(revenue), fixed: round(fixed), variable: round(variable), variableShare: Math.round(share * 1000) / 10, breakEven: share < 1 ? round(fixed / (1 - share)) : null };
}
