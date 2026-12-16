// Item 241: recibo numerado de pagamento recebido, em HTML pronto para imprimir ou salvar em PDF.
type R = Record<string, unknown>;
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string));
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const UNITS = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function below1000(n: number): string {
  if (n === 100) return "cem";
  const parts: string[] = [];
  if (n >= 100) { parts.push(HUNDREDS[Math.floor(n / 100)]); n %= 100; }
  if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` e ${UNITS[n % 10]}` : "")); } else if (n > 0) parts.push(UNITS[n]);
  return parts.join(" e ");
}
/** Valor por extenso em reais (até 999.999.999,99). */
export function amountInWords(value: number): string {
  const cents = Math.round(value * 100) % 100, whole = Math.floor(Math.round(value * 100) / 100);
  const millions = Math.floor(whole / 1_000_000), thousands = Math.floor(whole % 1_000_000 / 1000), rest = whole % 1000;
  // Liga com "e" quando o grupo seguinte é menor que 100 ou redondo (mil e cem, mil e quinhentos, um milhão e duzentos mil).
  const groups: [string, number][] = [];
  if (millions) groups.push([`${below1000(millions)} ${millions === 1 ? "milhão" : "milhões"}`, millions * 1_000_000]);
  if (thousands) groups.push([thousands === 1 ? "mil" : `${below1000(thousands)} mil`, thousands * 1000]);
  if (rest) groups.push([below1000(rest), rest]);
  const round = (n: number) => n < 100 || (n < 1000 && n % 100 === 0) || (n >= 1000 && n < 1_000_000 && (n / 1000 < 100 || (n / 1000) % 100 === 0));
  let text = groups.length ? groups.map(([words, n], index) => index === 0 ? words : `${round(n) ? " e " : " "}${words}`).join("") : "zero";
  text += whole === 1 ? " real" : (millions && !thousands && !rest ? " de reais" : " reais");
  if (cents) text += ` e ${below1000(cents)} centavo${cents === 1 ? "" : "s"}`;
  return text;
}

export function receiptHtml(input: { company: { name: string; doc?: string; city?: string; phone?: string }; record: R; settlement: R }) {
  const value = Number(input.settlement.value ?? input.settlement.principal) || 0;
  const date = String(input.settlement.paymentDate ?? input.settlement.createdAt ?? "").slice(0, 10);
  const number = `REC-${String(input.settlement.id ?? "").replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase() || Date.now().toString(36).toUpperCase()}`;
  const day = date ? date.split("-").reverse().join("/") : new Date().toLocaleDateString("pt-BR");
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Recibo ${esc(number)}</title><style>
  body{font-family:Arial,sans-serif;color:#0b2545;margin:0;padding:32px;background:#f4f7fb}.r{max-width:720px;margin:auto;background:#fff;border:2px solid #0655a8;border-radius:12px;padding:28px}
  h1{margin:0;font-size:26px;color:#0655a8}.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1px solid #d9e2ec;padding-bottom:14px}
  .v{font-size:24px;font-weight:800;border:2px solid #0655a8;border-radius:10px;padding:8px 14px}p{line-height:1.6;font-size:15px}.sig{margin-top:56px;text-align:center}.sig span{display:inline-block;border-top:1px solid #0b2545;padding-top:6px;min-width:320px}
  small{color:#486581}.actions{text-align:center;margin:16px}@media print{.actions{display:none}body{background:#fff;padding:0}.r{border-width:1px}}</style></head><body>
  <div class="actions"><button onclick="window.print()">Imprimir / salvar PDF</button></div>
  <div class="r"><div class="top"><div><h1>RECIBO</h1><small>Nº ${esc(number)}</small></div><div class="v">${esc(money(value))}</div></div>
  <p>Recebemos de <b>${esc(input.record.client || "cliente")}</b> a importância de <b>${esc(money(value))}</b> (${esc(amountInWords(value))}), referente a <b>${esc(input.record.name || input.record.id)}</b>${input.settlement.method ? `, pago por ${esc(input.settlement.method)}` : ""}.</p>
  <p>Para clareza, firmamos o presente recibo.</p>
  <p>${esc(input.company.city || "")}${input.company.city ? ", " : ""}${esc(day)}.</p>
  <div class="sig"><span><b>${esc(input.company.name)}</b><br><small>${esc(input.company.doc || "")}${input.company.phone ? ` • ${esc(input.company.phone)}` : ""}</small></span></div></div></body></html>`;
}
