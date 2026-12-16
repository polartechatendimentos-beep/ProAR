// Item 239: valor atualizado do título em atraso (multa 2% + juros de 1% ao mês pro rata), só para exibir e cobrar na 2ª via.
export const LATE_FINE_PERCENT = 2;
export const LATE_INTEREST_MONTHLY_PERCENT = 1;

export function lateCharges(outstanding: number, dueDate: string, todayIso: string) {
  if (!(outstanding > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate >= todayIso) return null;
  const days = Math.round((Date.parse(`${todayIso}T12:00:00Z`) - Date.parse(`${dueDate}T12:00:00Z`)) / 86_400_000);
  const fine = Math.round(outstanding * LATE_FINE_PERCENT) / 100;
  const interest = Math.round(outstanding * LATE_INTEREST_MONTHLY_PERCENT / 30 * days) / 100;
  return { days, fine, interest, updated: Math.round((outstanding + fine + interest) * 100) / 100 };
}
