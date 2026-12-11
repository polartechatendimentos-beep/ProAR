import type { chatBudgetPreviews } from "./chatdesk-actions.ts";

type Budget = ReturnType<typeof chatBudgetPreviews>[number];
type Line = Budget["scope"][number];

function remaining(source: Line[], against: Line[]) {
  const counts = new Map<string, number>();
  for (const line of against) {
    const key = JSON.stringify(line);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return source.filter(line => {
    const key = JSON.stringify(line);
    const count = counts.get(key) ?? 0;
    if (count === 0) return true;
    counts.set(key, count - 1);
    return false;
  });
}

export function compareChatBudgets(original: Budget, revised: Budget) {
  const changed = <T>(before: T, after: T) =>
    JSON.stringify(before) === JSON.stringify(after) ? undefined : { before, after };
  return {
    total: changed(original.total, revised.total),
    discount: changed(original.discount ?? 0, revised.discount ?? 0),
    reference: changed(original.reference, revised.reference),
    validity: changed(original.validUntil, revised.validUntil),
    payment: changed(original.paymentMethod, revised.paymentMethod),
    installments: changed(original.installments, revised.installments),
    scopeComplete: original.scopeComplete && revised.scopeComplete,
    removed: remaining(original.scope, revised.scope),
    added: remaining(revised.scope, original.scope),
  };
}
