import {centsToMoney,moneyToCents} from "./money-input.ts";
import {PDV_TERM_TITLE_PREFIX,pdvSaleDay} from "./pdv-payments.ts";

export const PDV_SETTLEMENT_METHODS = ["Pix","Dinheiro","Cartão de débito","Cartão de crédito"] as const;

export type Receivable = {
  id: string;
  name?: string;
  value?: number;
  settledValue?: number;
  transactionType?: string;
  category?: string;
  client?: string;
  customerId?: string;
  date?: string;
  dueDate?: string;
  status?: string;
  saleId?: string;
  serviceOrderId?: string;
  installmentNumber?: number;
  installmentCount?: number;
  settlementHistory?: unknown;
};

export function dueDay(record: Receivable) {
  const day=String(record.dueDate||record.date||"").slice(0,10);
  return validPdvDate(day)?day:"";
}

export function validPdvDate(day: unknown): day is string {
  if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date=new Date(day+"T00:00:00Z");
  return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===day;
}

export function openReceivableCents(record: Receivable) {
  if(/cancelad|inativ|recebida$|^paga$/i.test(record.status||""))return 0;
  return Math.max(0,moneyToCents(record.value)-moneyToCents(record.settledValue));
}

export function isPdvTermTitle(title: Receivable, saleId: string) {
  return Boolean(saleId&&title.id.startsWith(PDV_TERM_TITLE_PREFIX)&&title.saleId===saleId&&title.transactionType==="Receber");
}

export function saleReceivables(records: Receivable[], saleId: string) {
  return records.filter(title=>isPdvTermTitle(title,saleId)).sort((a,b)=>(a.installmentNumber||0)-(b.installmentNumber||0));
}

export function customerReceivableSummary(records: Receivable[], customerId: string, ownerOf: (record: Receivable)=>string | undefined, today = pdvSaleDay()) {
  let total=0, late=0, lateCount=0, nextDay="";
  for (const title of records) {
    if(!customerId||ownerOf(title)!==customerId)continue;
    const payable=title.transactionType==="Pagar"||(!title.transactionType&&/pagar|compra|fornecedor/i.test(`${title.name||""} ${title.category||""}`));
    if(payable)continue;
    const open=openReceivableCents(title);
    if(open<=0)continue;
    total+=open;
    const due=dueDay(title);
    if(!due)continue;
    if(due<today){late+=open;lateCount++;}
    else if(!nextDay||due<nextDay)nextDay=due;
  }
  return {open:centsToMoney(total),overdue:centsToMoney(late),overdueCount:lateCount,nextDue:nextDay};
}
