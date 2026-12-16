// Item 228: extrato do cliente (em aberto, vencido e recebido nos últimos 12 meses) pronto para enviar ou imprimir.
type R = Record<string, unknown>;
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string));
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (value: unknown) => String(value || "").slice(0, 10).split("-").reverse().join("/");
const n = (v: unknown) => Number(v) || 0;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function customerStatement(records: R[], customer: { id?: string; name: string }, todayIso: string) {
  const since = `${Number(todayIso.slice(0, 4)) - 1}${todayIso.slice(4, 10)}`;
  const mine = records.filter(row => row.transactionType !== "Pagar" && !/cancelad/i.test(String(row.status ?? "")) && ((customer.id && row.customerId === customer.id) || plain(row.client) === plain(customer.name)));
  const open = mine.map(row => ({ row, rest: Math.max(0, n(row.value) - n(row.settledValue)) })).filter(item => item.rest > 0.004).sort((a, b) => String(a.row.dueDate).localeCompare(String(b.row.dueDate)));
  const paid = mine.flatMap(row => { const reversed = new Set((Array.isArray(row.reversalHistory) ? row.reversalHistory as R[] : []).map(item => String(item.settlementId ?? ""))); return (Array.isArray(row.settlementHistory) ? row.settlementHistory as R[] : []).filter(entry => !reversed.has(String(entry.id ?? "")) && String(entry.paymentDate ?? "") >= since).map(entry => ({ row, entry })); }).sort((a, b) => String(b.entry.paymentDate).localeCompare(String(a.entry.paymentDate)));
  const overdue = open.filter(item => String(item.row.dueDate || "") < todayIso).reduce((s, item) => s + item.rest, 0);
  const toCome = open.filter(item => String(item.row.dueDate || "") >= todayIso).reduce((s, item) => s + item.rest, 0);
  return { open, paid, overdue, toCome, paidTotal: paid.reduce((s, item) => s + n(item.entry.value), 0) };
}

export function customerStatementHtml(input: { company: string; customer: { id?: string; name: string }; records: R[]; todayIso: string }) {
  const data = customerStatement(input.records, input.customer, input.todayIso);
  const openRows = data.open.map(({ row, rest }) => `<tr${String(row.dueDate || "") < input.todayIso ? ' class="late"' : ""}><td>${esc(row.name || row.id)}</td><td>${esc(day(row.dueDate))}</td><td class="n">${esc(money(n(row.value)))}</td><td class="n">${esc(money(rest))}</td></tr>`).join("") || '<tr><td colspan="4">Nada em aberto.</td></tr>';
  const paidRows = data.paid.map(({ row, entry }) => `<tr><td>${esc(row.name || row.id)}</td><td>${esc(day(entry.paymentDate))}</td><td>${esc(entry.method || "")}</td><td class="n">${esc(money(n(entry.value)))}</td></tr>`).join("") || '<tr><td colspan="4">Nenhum pagamento nos últimos 12 meses.</td></tr>';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Extrato ${esc(input.customer.name)}</title><style>
  body{font-family:Arial,sans-serif;color:#0b2545;margin:0;padding:28px;background:#f4f7fb}.s{max-width:820px;margin:auto;background:#fff;border-radius:12px;padding:24px;border:1px solid #d9e2ec}
  h1{margin:0;color:#0655a8;font-size:22px}h2{font-size:15px;margin:22px 0 8px;color:#334e68;text-transform:uppercase;letter-spacing:.05em}
  .k{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.k div{flex:1;min-width:150px;border-radius:10px;padding:10px 12px;background:#eef6fc}.k div.late{background:#fdecea;color:#b42318}.k b{display:block;font-size:19px}
  table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:8px;border-bottom:1px solid #e3eaf2;text-align:left}th{font-size:12px;color:#486581}td.n,th.n{text-align:right}tr.late td{color:#b42318}
  .a{text-align:center;margin:14px}@media print{.a{display:none}body{background:#fff;padding:0}.s{border:0}}</style></head><body>
  <div class="a"><button onclick="window.print()">Imprimir / salvar PDF</button></div>
  <div class="s"><h1>Extrato do cliente</h1><div>${esc(input.customer.name)} • ${esc(input.company)} • emitido em ${esc(day(input.todayIso))}</div>
  <div class="k"><div class="late"><small>Vencido</small><b>${esc(money(data.overdue))}</b></div><div><small>A vencer</small><b>${esc(money(data.toCome))}</b></div><div><small>Pago em 12 meses</small><b>${esc(money(data.paidTotal))}</b></div></div>
  <h2>Em aberto</h2><table><thead><tr><th>Lançamento</th><th>Vencimento</th><th class="n">Valor</th><th class="n">Restante</th></tr></thead><tbody>${openRows}</tbody></table>
  <h2>Pagamentos (12 meses)</h2><table><thead><tr><th>Lançamento</th><th>Data</th><th>Forma</th><th class="n">Valor</th></tr></thead><tbody>${paidRows}</tbody></table></div></body></html>`;
}
