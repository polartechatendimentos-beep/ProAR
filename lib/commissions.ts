import {confirmedCommissionPayment} from "./commission-payment-proof.ts";
import {agendaToday} from "./agenda-calendar.ts";
// Item 54: comissão do mês por técnico (OS concluídas) e por vendedor (vendas confirmadas), pelo % do cadastro do funcionário.
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type CommissionRow = { person: string; role: "Técnico" | "Vendedor"; base: number; rate: number; commission: number; count: number; missingRate: boolean; eligibleCommission:number; eligibleCount:number; pendingCommission:number };

/** Valor da OS: total lançado ou, na falta, a conta a receber gerada para ela. */
export function orderBillableValue(order: R, receivables: Map<string, number>) {
  return n(order.total) || n(order.nfseValue) || receivables.get(String(order.id ?? "")) || 0;
}

export function receivableByOrder(financial: R[]) {
  const map = new Map<string, number>();
  for (const row of financial) if (row.serviceOrderId && !/cancelad|estornad/i.test(String(row.status ?? ""))) map.set(String(row.serviceOrderId), (map.get(String(row.serviceOrderId)) || 0) + n(row.value));
  return map;
}

export function monthlyCommissions(input: { orders: R[]; sales: R[]; employees: R[]; financial: R[]; ledger?:R[]; month: string; today?:string }): CommissionRow[] {
  const receivables = receivableByOrder(input.financial);
  const rateOf = (person: string) => { const matches=input.employees.filter(item => plain(item.name) === plain(person) || plain(item.username) === plain(person)||plain(item.employeeUsername)===plain(person)); const rate=matches.length===1?n(matches[0].commissionPercent):0;return rate>0&&rate<=100?rate:0; };
  const rows = new Map<string, CommissionRow>();
  const sourceCounts=new Map<string,number>();
  for(const [kind,records] of [["order",input.orders],["sale",input.sales]] as const)for(const record of records)if(record.id){const k=kind+":"+record.id;sourceCounts.set(k,(sourceCounts.get(k)||0)+1);}
  const add = (person: string, role: CommissionRow["role"], base: number,record:R,kind:"order"|"sale") => {
    if (!person || /nao definido|^-$/.test(plain(person)) || base <= 0) return;
    if(record.id&&(sourceCounts.get(kind+":"+record.id)||0)>1)return;
    const saleConfirmed=kind==="order"||/^(pedido confirmado|venda confirmada|concluid[ao]|faturad[ao]|finalizad[ao])$/.test(plain(record.status));
    const payment=saleConfirmed?confirmedCommissionPayment(record,kind,base,input.financial,input.ledger||[],input.today||agendaToday()):null;
    const accrued=String(record.date??"").slice(0,7)===input.month,eligible=payment?.paidAt.slice(0,7)===input.month;
    if(!accrued&&!eligible)return;
    const key = `${role}::${plain(person)}`;
    const rate = rateOf(person);
    const row = rows.get(key) ?? { person, role, base: 0, rate, commission: 0, count: 0, missingRate: !rate,eligibleCommission:0,eligibleCount:0,pendingCommission:0 };
    if(accrued){row.base=Math.round((row.base+base)*100)/100;row.count+=1;row.commission=Math.round(row.base*rate)/100;if(!payment)row.pendingCommission=Math.round((row.pendingCommission+Math.round(base*rate)/100)*100)/100;}
    if(eligible&&rate){row.eligibleCommission=Math.round((row.eligibleCommission+Math.round(base*rate)/100)*100)/100;row.eligibleCount+=1;}
    rows.set(key, row);
  };
  for (const order of input.orders) {
    if (!/^(concluid[ao]|servico concluido|finalizad[ao])$/.test(plain(order.status)) || order.noCharge === true) continue;
    add(String(order.tech ?? ""), "Técnico", orderBillableValue(order, receivables),order,"order");
  }
  for (const sale of input.sales) {
    if (/cancelad|estornad|rascunho/i.test(String(sale.status ?? ""))) continue;
    add(String(sale.seller ?? sale.salesperson ?? sale.responsible ?? ""), "Vendedor", n(sale.value),sale,"sale");
  }
  return [...rows.values()].sort((a, b) => b.commission - a.commission || b.base - a.base);
}
