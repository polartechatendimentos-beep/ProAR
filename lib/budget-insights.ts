// Itens 39, 41 e 42: validade, conversão e motivos de perda dos orçamentos.
type R = Record<string, unknown>;
const st = (r: R) => String(r.status || "Em elaboração");

export function budgetExpiry(record: R, todayIso: string): { label: string; tone: "danger" | "warning" } | null {
  const end = String(record.endDate || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || /aprovad|convertid|perdid|cancelad/i.test(st(record))) return null;
  const days = Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${todayIso}T12:00:00Z`)) / 86_400_000);
  if (days < 0) return { label: `Vencido há ${-days} dia${days === -1 ? "" : "s"}`, tone: "danger" };
  if (days <= 3) return { label: days === 0 ? "Vence hoje" : `Vence em ${days} dia${days === 1 ? "" : "s"}`, tone: "warning" };
  return null;
}

/** Conversão do período (pela data do orçamento). */
export function budgetFunnel(budgets: R[], sinceIso: string) {
  const inPeriod = budgets.filter(r => String(r.date || r.createdAt || "").slice(0, 10) >= sinceIso && !/cancelad/i.test(st(r)));
  const sent = inPeriod.filter(r => !/elabora/i.test(st(r)));
  const won = sent.filter(r => /aprovad|convertid/i.test(st(r)));
  const lost = sent.filter(r => /perdid/i.test(st(r)));
  const value = (rows: R[]) => rows.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const reasons = new Map<string, number>();
  for (const r of lost) { const reason = String(r.lossReason || "Sem motivo informado").trim(); reasons.set(reason, (reasons.get(reason) || 0) + 1); }
  const decided = won.length + lost.length;
  return { sent: sent.length, won: won.length, lost: lost.length, open: sent.length - decided, wonValue: value(won), openValue: value(sent.filter(r => !/aprovad|convertid|perdid/i.test(st(r)))), rate: decided ? Math.round(won.length / decided * 100) : null, reasons: [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 3) };
}
