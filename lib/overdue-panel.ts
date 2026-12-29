import { moneyToCents } from "./money-input.ts";
import { agendaToday, validAgendaDate } from "./agenda-calendar.ts";
import { matchesServiceOrderFilter } from "./dashboard-order-filters.ts";

type GenericRecord = Record<string, unknown>;

export type OverdueOrder = { id: string; client: string; service: string; tech: string; date: string; time: string; status: string; daysLate: number };
export type OverdueTitle = { id: string; name: string; client: string; dueDate: string; daysLate: number; balance: number; kind: "Receber" | "Pagar" };
export type OverduePanel = {
  today: string;
  orders: OverdueOrder[];
  titles: OverdueTitle[];
  totals: { orders: number; titles: number; receivable: number; payable: number };
};

export function titleDateOnly(value: unknown) {
  const raw = String(value ?? "").trim();
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw)?.[1];
  if (iso) return iso;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(raw);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : "";
}

function daysBetween(from: string, to: string) {
  return Math.round((new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86400000);
}

const cents = (value: unknown) => Math.round((Number(value) || 0) * 100);

export function titleBalance(record: GenericRecord) {
  if (/cancelad/i.test(String(record.status ?? ""))) return 0;
  return Math.max(0, cents(record.value) - cents(record.settledValue)) / 100;
}

export function isPayableTitle(record: GenericRecord) {
  return record.transactionType === "Pagar" || (record.transactionType !== "Receber" && /pagar|compra|fornecedor/i.test(`${record.name ?? ""} ${record.category ?? ""}`));
}

/** Whole-portfolio balance used by both the dashboard and Financeiro.
 * It is not cash in the bank and ignores the dashboard's OS date filter.
 * Legacy titles with a residual are included as in Financeiro, without
 * inferring any payment or changing the underlying ledger. */
export function financialPortfolioTotals(records:readonly GenericRecord[]){
 let receivable=0,payable=0,count=0;
 for(const row of records){
  if(/cancelad/i.test(String(row.status??"")))continue;
  const remainder=Math.max(0,moneyToCents(row.value)-moneyToCents(row.settledValue));
  if(!remainder)continue;
  count++;
  if(isPayableTitle(row))payable+=remainder;else receivable+=remainder;
 }
 return {receivable:receivable/100,payable:payable/100,predicted:(receivable-payable)/100,count};
}

/** A title partially paid/received still has a balance. Only final states are excluded. */
export function openFinancialTitle(record: GenericRecord) {
  return Boolean(record.id) && titleBalance(record) > 0 && !/^(paga|recebida)$/i.test(String(record.status ?? "").trim());
}

export function financialDueCounts(records: readonly GenericRecord[], today: string) {
  let overdue = 0, todayCount = 0;
  for (const record of records) {
    if (!openFinancialTitle(record)) continue;
    const dueDate = titleDateOnly(record.dueDate || record.date || record.firstDueDate);
    if (!validAgendaDate(dueDate)) continue;
    if (dueDate < today) overdue++;
    else if (dueDate === today) todayCount++;
  }
  return { overdue, today: todayCount };
}

export function buildOverduePanel(serviceOrders: GenericRecord[], modules: Record<string, GenericRecord[]>, now = new Date()): OverduePanel {
  const today = agendaToday(now);
  const orders: OverdueOrder[] = [];
  for (const order of serviceOrders || []) {
    const shaped = { status: String(order.status ?? ""), date: titleDateOnly(order.date), tech: String(order.tech ?? "") };
    if (!order.id || !matchesServiceOrderFilter(shaped, "Atrasadas", today)) continue;
    orders.push({ id: String(order.id), client: String(order.client ?? ""), service: String(order.service ?? ""), tech: shaped.tech, date: shaped.date, time: String(order.time ?? ""), status: shaped.status, daysLate: daysBetween(shaped.date, today) });
  }
  const titles: OverdueTitle[] = [];
  for (const record of modules?.Financeiro || []) {
    const balance = titleBalance(record);
    if (!openFinancialTitle(record)) continue;
    const dueDate = titleDateOnly(record.dueDate || record.date || record.firstDueDate);
    if (!validAgendaDate(dueDate) || dueDate >= today) continue;
    titles.push({ id: String(record.id), name: String(record.name || record.id), client: String(record.client ?? record.supplier ?? ""), dueDate, daysLate: daysBetween(dueDate, today), balance, kind: isPayableTitle(record) ? "Pagar" : "Receber" });
  }
  orders.sort((a, b) => b.daysLate - a.daysLate || a.id.localeCompare(b.id, "pt-BR"));
  titles.sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance);
  const sum = (kind: OverdueTitle["kind"]) => titles.filter(item => item.kind === kind).reduce((total, item) => total + cents(item.balance), 0) / 100;
  return { today, orders, titles, totals: { orders: orders.length, titles: titles.length, receivable: sum("Receber"), payable: sum("Pagar") } };
}

export function rescheduleError(date: string, today: string) {
  if (!validAgendaDate(date)) return "Escolha uma data válida.";
  if (date < today) return "Escolha hoje ou uma data futura.";
  return "";
}
