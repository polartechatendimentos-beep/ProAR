// Itens 372 (sazonalidade) e 382 (alerta de queda no faturamento).
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;

/** OS por mês (pela data de atendimento) nos últimos `months` meses, separadas em concluídas e demais. */
export function monthlyOrderSeries(orders: R[], todayIso: string, months = 12) {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) { const d = new Date(`${todayIso.slice(0, 7)}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - i); keys.push(d.toISOString().slice(0, 7)); }
  const rows = keys.map(month => ({ month, concluded: 0, other: 0 }));
  for (const order of orders) {
    if (/cancel/i.test(String(order.status ?? ""))) continue;
    const index = keys.indexOf(String(order.date ?? "").slice(0, 7));
    if (index < 0) continue;
    if (/conclu/i.test(String(order.status ?? ""))) rows[index].concluded += 1; else rows[index].other += 1;
  }
  const peak = rows.reduce((best, row) => row.concluded + row.other > best.concluded + best.other ? row : best, rows[0]);
  return { rows, peakMonth: peak && peak.concluded + peak.other > 0 ? peak.month : null };
}

/** Receita lançada (contas a receber criadas) na semana atual vs média das 8 anteriores; alerta se cair 30% ou mais. */
export function weeklyRevenueDrop(financial: R[], todayIso: string) {
  const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
  const today = day(todayIso);
  const weeks = Array.from({ length: 9 }, () => 0);
  for (const row of financial) {
    if (row.transactionType === "Pagar" || /cancelad|estornad/i.test(String(row.status ?? ""))) continue;
    const created = String(row.competenceDate || row.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(created)) continue;
    const age = Math.floor((today - day(created)) / 86_400_000);
    if (age < 0 || age >= 63) continue;
    weeks[Math.floor(age / 7)] += n(row.value);
  }
  const current = weeks[0], previous = weeks.slice(1);
  const average = previous.reduce((s, v) => s + v, 0) / previous.length;
  if (!(average > 0) || previous.filter(v => v > 0).length < 4) return null;
  const drop = Math.round((1 - current / average) * 100);
  return drop >= 30 ? { current, average: Math.round(average * 100) / 100, drop } : null;
}

export function pmocOnTimeRate(statuses: string[]) {
  return statuses.length ? Math.round(statuses.filter(status => status === "Em dia").length / statuses.length * 100) : null;
}
