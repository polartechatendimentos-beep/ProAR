// Itens 376 e 377: tempo entre a abertura e o atendimento, e resolução na primeira visita.
type R = Record<string, unknown>;

/** Aceita ISO (2026-12-16...) e o formato brasileiro gravado pelo sistema (16/12/2026, 10:00:00). */
export function parseDay(value: unknown): string {
  const text = String(value ?? "").trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : "";
}
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export function serviceIndicators(orders: R[], month: string) {
  const done = orders.filter(order => /conclu/i.test(String(order.status ?? "")) && String(order.date ?? "").slice(0, 7) === month);
  const leads = done.map(order => { const opened = parseDay(order.createdAt), served = parseDay(order.date); return opened && served && served >= opened ? days(opened, served) : null; }).filter((value): value is number => value !== null);
  const firstVisit = done.filter(order => !(Number(order.rescheduleCount) > 0) && !order.returnOf && !/retorno|garantia/i.test(String(order.service ?? ""))).length;
  const rescheduled = orders.filter(order => String(order.date ?? "").slice(0, 7) === month && Number(order.rescheduleCount) > 0).length;
  // Item 145: causas de cancelamento do mês.
  const reasons = new Map<string, number>();
  for (const order of orders) {
    if (!/cancel/i.test(String(order.status ?? "")) || String(order.date ?? "").slice(0, 7) !== month) continue;
    const reason = String(order.cancellationReason || order.changeReason || "Sem motivo informado").trim().slice(0, 60);
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
  }
  return {
    cancelled: [...reasons.values()].reduce((s, v) => s + v, 0),
    cancelReasons: [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 3),
    concluded: done.length,
    averageLeadDays: leads.length ? Math.round(leads.reduce((s, v) => s + v, 0) / leads.length * 10) / 10 : null,
    firstVisitRate: done.length ? Math.round(firstVisit / done.length * 100) : null,
    rescheduled,
  };
}
