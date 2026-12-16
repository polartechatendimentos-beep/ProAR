// Item 54: comissão do mês por técnico (OS concluídas) e por vendedor (vendas confirmadas), pelo % do cadastro do funcionário.
type R = Record<string, unknown>;
const n = (v: unknown) => Number(v) || 0;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type CommissionRow = { person: string; role: "Técnico" | "Vendedor"; base: number; rate: number; commission: number; count: number; missingRate: boolean };

/** Valor da OS: total lançado ou, na falta, a conta a receber gerada para ela. */
export function orderBillableValue(order: R, receivables: Map<string, number>) {
  return n(order.total) || n(order.nfseValue) || receivables.get(String(order.id ?? "")) || 0;
}

export function receivableByOrder(financial: R[]) {
  const map = new Map<string, number>();
  for (const row of financial) if (row.serviceOrderId && !/cancelad|estornad/i.test(String(row.status ?? ""))) map.set(String(row.serviceOrderId), (map.get(String(row.serviceOrderId)) || 0) + n(row.value));
  return map;
}

export function monthlyCommissions(input: { orders: R[]; sales: R[]; employees: R[]; financial: R[]; month: string }): CommissionRow[] {
  const receivables = receivableByOrder(input.financial);
  const rateOf = (person: string) => { const employee = input.employees.find(item => plain(item.name) === plain(person) || plain(item.username) === plain(person)); return employee ? n(employee.commissionPercent) : 0; };
  const rows = new Map<string, CommissionRow>();
  const add = (person: string, role: CommissionRow["role"], base: number) => {
    if (!person || /nao definido|^-$/.test(plain(person)) || base <= 0) return;
    const key = `${role}::${plain(person)}`;
    const rate = rateOf(person);
    const row = rows.get(key) ?? { person, role, base: 0, rate, commission: 0, count: 0, missingRate: !rate };
    row.base = Math.round((row.base + base) * 100) / 100; row.count += 1; row.commission = Math.round(row.base * rate) / 100;
    rows.set(key, row);
  };
  for (const order of input.orders) {
    if (!/conclu/i.test(String(order.status ?? "")) || String(order.date ?? "").slice(0, 7) !== input.month || order.noCharge === true) continue;
    add(String(order.tech ?? ""), "Técnico", orderBillableValue(order, receivables));
  }
  for (const sale of input.sales) {
    if (/cancelad|estornad|rascunho/i.test(String(sale.status ?? "")) || String(sale.date ?? "").slice(0, 7) !== input.month) continue;
    add(String(sale.seller ?? sale.salesperson ?? sale.responsible ?? ""), "Vendedor", n(sale.value));
  }
  return [...rows.values()].sort((a, b) => b.commission - a.commission || b.base - a.base);
}
