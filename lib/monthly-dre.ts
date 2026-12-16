// Item 49: DRE gerencial mês a mês por categoria, em regime de caixa (baixas efetivas, menos estornos).
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;
// Explicit direction overrides legacy free-text classification.
const payable = (r: R) => r.transactionType === "Pagar" || (r.transactionType !== "Receber" && /pagar|compra|fornecedor/i.test(`${r.name ?? ""} ${r.category ?? ""}`));

export function monthlyDre(records: R[], now = new Date(), months = 6) {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) keys.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const lines = new Map<string, { label: string; kind: "Receita" | "Despesa"; values: number[] }>();
  for (const r of records) {
    const reversed = new Set((Array.isArray(r.reversalHistory) ? r.reversalHistory as R[] : []).map(x => String(x.settlementId ?? "")));
    const history = Array.isArray(r.settlementHistory) ? r.settlementHistory as R[] : [];
    const kind: "Receita" | "Despesa" = payable(r) ? "Despesa" : "Receita";
    const label = String(r.category || (kind === "Receita" ? "Receitas diversas" : "Despesas diversas"));
    for (const entry of history) {
      if (reversed.has(String(entry.id ?? ""))) continue;
      const index = keys.indexOf(String(entry.paymentDate ?? entry.createdAt ?? "").slice(0, 7));
      if (index < 0) continue;
      const key = `${kind}::${label}`;
      const line = lines.get(key) ?? { label, kind, values: keys.map(() => 0) };
      line.values[index] = Math.round((line.values[index] + n(entry.value ?? entry.principal)) * 100) / 100;
      lines.set(key, line);
    }
  }
  const total = (line: { values: number[] }) => line.values.reduce((s, v) => s + v, 0);
  const all = [...lines.values()].sort((a, b) => (a.kind === b.kind ? total(b) - total(a) : a.kind === "Receita" ? -1 : 1));
  const sum = (kind: string) => keys.map((_, i) => Math.round(all.filter(l => l.kind === kind).reduce((s, l) => s + l.values[i], 0) * 100) / 100);
  const revenue = sum("Receita"), expense = sum("Despesa");
  return { months: keys, lines: all, revenue, expense, result: keys.map((_, i) => Math.round((revenue[i] - expense[i]) * 100) / 100) };
}
