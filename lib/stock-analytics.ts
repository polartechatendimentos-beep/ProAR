// Itens 280 (curva ABC), 281 (itens parados), 283 (histórico de preço de compra) e 292 (compra acima da média).
type R = Record<string, any>;
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const at = (m: R) => Date.parse(String(m.createdAt ?? m.date ?? ""));
const isOut = (m: R) => n(m.quantity) < 0 && !/transfer/i.test(String(m.movementType ?? m.kind ?? ""));
const unitCost = (p: R) => [p.averageCost, p.cost].map(n).find(value => value > 0) ?? null;
const products = (list: R[]) => list.filter(p => String(p.kind ?? "Produto") !== "Serviço" && !/inativ/i.test(String(p.status ?? "")));

export type AbcRow = { id: string; name: string; quantity: number; value: number; share: number; cls: "A" | "B" | "C" };
/** Usa o custo registrado na saída ou, se ausente, o custo atual identificado como estimativa. */
export function stockConsumptionValuation(list: R[], book: R[], now = new Date(), days = 365) {
  const atEnd=now.getTime(), since=atEnd-days*86_400_000;
  const known=new Map(products(list).map(p=>[String(p.id),p] as const));
  const used=new Map<string,{quantity:number;value:number}>();
  let estimatedMovements=0, unpricedMovements=0;
  for (const m of book) {
    const t=at(m), product=known.get(String(m.productId));
    if(!product||!isOut(m)||!Number.isFinite(t)||t<since||t>atEnd)continue;
    const cashCents=n(m.unitCostReferenceCents);
    const recorded=m.costReferenceSource==="catalog_at_withdrawal"&&cashCents>0&&Number.isSafeInteger(cashCents);
    const cost=recorded?cashCents/100:unitCost(product);
    if(cost===null){unpricedMovements++;continue;}
    if(!recorded)estimatedMovements++;
    const key=String(product.id),row=used.get(key)??{quantity:0,value:0}, q=-n(m.quantity);
    row.quantity+=q;row.value+=q*cost;used.set(key,row);
  }
  const rows=[...used].map(([id,row])=>({id,name:String(known.get(id)?.name||id),quantity:Math.round(row.quantity*1000)/1000,value:Math.round(row.value*100)/100})).filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
  const total=rows.reduce((sum,row)=>sum+row.value,0);
  let acc=0;
  const classified=rows.map(row=>{
    const before=acc;acc+=row.value;
    return {...row,share:Math.round(row.value/total*1000)/10,cls:before/total<0.8?"A":before/total<0.95?"B":"C"} as AbcRow;
  });
  return {rows:classified,estimatedMovements,unpricedMovements};
}

export function abcCurve(list: R[], book: R[], now = new Date(), days = 365): AbcRow[] {
  return stockConsumptionValuation(list,book,now,days).rows;
}

/** Produtos com saldo e sem nenhuma saída há `days` dias (ou nunca). */
export function idleStock(list: R[], book: R[], now = new Date(), days = 180) {
  const lastOut = new Map<string, number>();
  for (const m of book) { const t = at(m); if (!isOut(m) || !Number.isFinite(t) || t > now.getTime()) continue; const id = String(m.productId); if (t > (lastOut.get(id) || 0)) lastOut.set(id, t); }
  const limit = now.getTime() - days * 86_400_000;
  return products(list).filter(p => n(p.stockCurrent) > 0 && (lastOut.get(String(p.id)) || 0) < limit).map(p => {
    const last = lastOut.get(String(p.id));
    const cost=unitCost(p);
    return { id: String(p.id), name: String(p.name || p.id), stock: n(p.stockCurrent), value: cost===null?null:Math.round(n(p.stockCurrent) * cost * 100) / 100, lastOut: last ? new Date(last).toISOString().slice(0, 10) : "", idleDays: last ? Math.floor((now.getTime() - last) / 86_400_000) : null };
  }).sort((a, b) => (b.value??-1) - (a.value??-1));
}

const purchaseDate = (p: R) => String(p.receivedAt || p.date || p.createdAt || "").slice(0, 10);
const lineFor = (purchase: R, product: R) => (Array.isArray(purchase.purchaseItems) ? purchase.purchaseItems : []).find((l: R) => (l.productId && l.productId === product.id) || (!l.productId && plain(l.description) && plain(l.description) === plain(product.name)));

/** Compras não canceladas que têm este produto, da mais recente para a mais antiga. */
export function purchasePriceHistory(product: R, purchases: R[], limit = 12) {
  return purchases.filter(p => !/cancel/i.test(String(p.status ?? ""))).map(p => { const line = lineFor(p, product); return line && n(line.unitValue) > 0 ? { purchaseId: String(p.id), date: purchaseDate(p), supplier: String(p.supplier || p.client || ""), unitValue: n(line.unitValue), status: String(p.status || "") } : null; }).filter((x): x is NonNullable<typeof x> => Boolean(x)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** Itens da compra com preço `threshold`% acima da média das compras recebidas anteriores (mín. 2). */
export function purchasePriceAlerts(purchase: R | undefined, purchases: R[], list: R[], threshold = 15) {
  if (!purchase) return [];
  const byId = new Map(list.map(p => [String(p.id), p]));
  const out: { itemId: string; description: string; unitValue: number; average: number; percent: number }[] = [];
  for (const line of Array.isArray(purchase.purchaseItems) ? purchase.purchaseItems : []) {
    const product = (line.productId && byId.get(String(line.productId))) || list.find(p => plain(p.name) && plain(p.name) === plain(line.description));
    if (!product || n(line.unitValue) <= 0) continue;
    const previous = purchasePriceHistory(product, purchases.filter(p => p.id !== purchase.id && /receb/i.test(String(p.status ?? ""))), 6).map(h => h.unitValue);
    if (previous.length < 2) continue;
    const average = previous.reduce((s, v) => s + v, 0) / previous.length;
    const percent = Math.round((n(line.unitValue) / average - 1) * 1000) / 10;
    if (percent > threshold) out.push({ itemId: String(line.id), description: String(line.description || product.name), unitValue: n(line.unitValue), average: Math.round(average * 100) / 100, percent });
  }
  return out;
}
