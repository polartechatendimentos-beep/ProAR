export const PDV_TERM_METHOD = "A prazo";
export const PDV_TERM_TITLE_PREFIX = "FIN-PDV-TERM-";
export const PDV_CASH_TITLE_PREFIX = "FIN-PDV-CASH-";
export const PDV_TERM_MAX_INSTALLMENTS = 36;
export const PDV_TERM_MAX_DAYS = 365;
export type PdvTerms = { installments: number; firstDueInDays: number; intervalDays: number };
export const DEFAULT_PDV_TERMS: PdvTerms = {installments:1,firstDueInDays:30,intervalDays:30};
export const pdvMethods = ["PIX", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Boleto", PDV_TERM_METHOD, "Outros"] as const;

export function pdvSaleDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit"}).format(now);
}

export function pdvTermsFrom(raw: unknown): PdvTerms | null {
  if (raw === undefined) return {...DEFAULT_PDV_TERMS};
  if (!raw || typeof raw !== "object") return null;
  const {installments,firstDueInDays,intervalDays}=raw as PdvTerms;
  const valid=(n:number,max:number)=>Number.isInteger(n)&&n>=1&&n<=max;
  if (!valid(installments,PDV_TERM_MAX_INSTALLMENTS) || !valid(firstDueInDays,PDV_TERM_MAX_DAYS)) return null;
  if (installments>1 && !valid(intervalDays,PDV_TERM_MAX_DAYS)) return null;
  return {installments,firstDueInDays,intervalDays:installments===1?DEFAULT_PDV_TERMS.intervalDays:intervalDays};
}

export function pdvTermSchedule(amount: number, terms: PdvTerms, saleDay = pdvSaleDay()) {
  const validated=pdvTermsFrom(terms);
  const total=cents(amount);
  if (!validated || total<validated.installments) return [];
  const {installments,firstDueInDays,intervalDays}=validated;
  const base=new Date(saleDay+"T00:00:00Z");
  if (!Number.isFinite(base.valueOf())) return [];
  const baseValue=Math.floor(total/installments), extra=total%installments;
  return Array.from({length:installments},(_,i)=>{
    const date=new Date(base);
    date.setUTCDate(date.getUTCDate()+firstDueInDays+i*intervalDays);
    return {number:i+1,value:(baseValue+(i<extra?1:0))/100,dueDate:date.toISOString().slice(0,10)};
  });
}

export function pdvTermAmount(raw: unknown) {
  const row = Array.isArray(raw) ? raw.find(item => item?.method === PDV_TERM_METHOD) : undefined;
  return Math.max(0, cents(row?.amount)) / 100;
}
export type PdvPayment = { method: string; amount: number };

function cents(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return -1;
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  return Number.isSafeInteger(rounded) && Math.abs(scaled - rounded) < 0.002 ? rounded : -1;
}

export function summarizePdvPayments(raw: unknown, total: number) {
  const totalCents = cents(total);
  const rows: PdvPayment[] = [];
  const seen = new Set<string>();
  let valid = Array.isArray(raw) && raw.length <= pdvMethods.length && totalCents >= 0;
  let paid = 0, nonCash = 0;
  for (const row of Array.isArray(raw) ? raw.slice(0, pdvMethods.length) : []) {
    const method = pdvMethods.find(option => option === row?.method);
    const amount = cents(row?.amount);
    if (!method || amount < 0 || seen.has(method)) { valid = false; continue; }
    seen.add(method);
    if (!amount) continue;
    paid += amount;
    if (method !== "Dinheiro") nonCash += amount;
    rows.push({ method, amount: amount / 100 });
  }
  valid = valid && Number.isSafeInteger(paid);
  const remaining = Math.max(0, totalCents - paid) / 100;
  const overpaid = nonCash > totalCents;
  const change = overpaid ? 0 : Math.max(0, paid - totalCents) / 100;
  const net = rows.flatMap(row => {
    const amount = row.method === "Dinheiro" ? (cents(row.amount) - cents(change)) / 100 : row.amount;
    return amount > 0 ? [{ method: row.method, amount }] : [];
  });
  const deferred = pdvTermAmount(net);
  return { valid, paid: paid / 100, deferred, immediate: Math.max(0, paid - cents(deferred) - cents(change)) / 100, remaining, overpaid, change, net, complete: valid && !remaining && !overpaid };
}
