// Item 244: fechamento do período financeiro. Até o mês fechado nada é lançado, alterado, baixado ou estornado.
type R = Record<string, unknown>;
export const LOCK_MODULE = "Fechamento financeiro";

export function closedThrough(modules: Record<string, R[] | undefined> | undefined): string {
  const value = String(modules?.[LOCK_MODULE]?.[0]?.closedThrough || "");
  return /^\d{4}-\d{2}$/.test(value) ? value : "";
}

export function isLockedDate(date: unknown, closed: string) {
  const month = String(date || "").slice(0, 7);
  return Boolean(closed && /^\d{4}-\d{2}$/.test(month) && month <= closed);
}

const label = (closed: string) => closed.split("-").reverse().join("/");
export const lockMessage = (closed: string) => `O financeiro está fechado até ${label(closed)}. Peça a reabertura do período para lançar ou alterar datas até esse mês.`;

/** Lançamentos alterados ou criados no período fechado (compara valor, datas e baixas). */
export function lockedFinancialChange(before: R[], after: R[], closed: string): string | null {
  if (!closed) return null;
  const byId = new Map(before.map(row => [String(row.id), row]));
  const key = (row: R) => JSON.stringify([row.value, row.dueDate, row.competenceDate, row.date, row.status === "Cancelado" ? "x" : ""]);
  for (const row of after) {
    const old = byId.get(String(row.id));
    const competence = row.competenceDate || row.date || row.dueDate;
    if (!old) { if (isLockedDate(competence, closed)) return `${row.name || row.id}: ${lockMessage(closed)}`; continue; }
    const oldCompetence = old.competenceDate || old.date || old.dueDate;
    if (key(old) !== key(row) && (isLockedDate(competence, closed) || isLockedDate(oldCompetence, closed))) return `${row.name || row.id}: ${lockMessage(closed)}`;
    const oldSettlements = new Set((Array.isArray(old.settlementHistory) ? old.settlementHistory as R[] : []).map(entry => String(entry.id)));
    const added = (Array.isArray(row.settlementHistory) ? row.settlementHistory as R[] : []).find(entry => !oldSettlements.has(String(entry.id)) && isLockedDate(entry.paymentDate, closed));
    if (added) return `${row.name || row.id}: baixa com data em período fechado. ${lockMessage(closed)}`;
  }
  return null;
}
