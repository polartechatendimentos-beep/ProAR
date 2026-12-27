import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "./pdv-price-tables.ts";
export const commercialPaymentMethods=["PIX","Dinheiro","Cartão de crédito","Cartão de débito","Boleto","Transferência"] as const;
export type CommercialPaymentPolicy={table:BudgetPriceTable;method:typeof commercialPaymentMethods[number];installments:number;adjustmentBps:number;enabled:boolean};
export type PaymentQuote={method:CommercialPaymentPolicy["method"];totalCents:number;installments:number;parts:number[]};
const key=(p:CommercialPaymentPolicy)=>JSON.stringify([p.table,p.method,p.installments]);
/** Explicit tenant-approved plans, no default terms or implied credit. */
export function validateCommercialPaymentPolicies(raw:unknown):CommercialPaymentPolicy[]{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>30)throw Error("Cadastre até 30 condições comerciais.");
 const policies=raw.map(row=>{
  if(!row||typeof row!=="object"||Array.isArray(row)||!BUDGET_PRICE_TABLES.includes(row.table)||!commercialPaymentMethods.includes(row.method)||typeof row.enabled!=="boolean"||!Number.isInteger(row.installments)||row.installments<1||row.installments>(row.method==="Cartão de crédito"?24:1)||!Number.isInteger(row.adjustmentBps)||row.adjustmentBps<0||row.adjustmentBps>5000)
   throw Error("Condição inválida: confira tabela, método, parcelas e acréscimo de 0 a 50%.");
  return {table:row.table,method:row.method,installments:row.installments,adjustmentBps:row.adjustmentBps,enabled:row.enabled} as CommercialPaymentPolicy;
 });
 if(new Set(policies.map(key)).size!==policies.length)throw Error("Há condições repetidas para a mesma tabela, método e número de parcelas.");
 return policies;
}
/** Per-table lookup. Integer cent arithmetic with exact partition. No payment,
 * financing, billing, or reservation is created. No fallback to another table. */
export function commercialPaymentQuotes(totalCents:number,table:BudgetPriceTable,raw:unknown):PaymentQuote[]{
 if(!Number.isSafeInteger(totalCents)||totalCents<1||totalCents>100_000_000_000||!BUDGET_PRICE_TABLES.includes(table))return [];
 const policies=validateCommercialPaymentPolicies(raw);
 return policies.filter(p=>p.enabled&&p.table===table).flatMap(p=>{
  const total=Math.round(totalCents*(10000+p.adjustmentBps)/10000);
  if(!Number.isSafeInteger(total)||total<p.installments)return [];
  const floor=Math.floor(total/p.installments),rest=total%p.installments;
  return [{method:p.method,totalCents:total,installments:p.installments,parts:Array.from({length:p.installments},(_,i)=>floor+(i<rest?1:0))}];
 });
}
const money=(n:number)=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function commercialPaymentLabel(plan:PaymentQuote){
 const groups=[...new Set(plan.parts)].map(value=>plan.parts.filter(n=>n===value).length+"× "+money(value));
 return plan.method+": total "+money(plan.totalCents)+(plan.installments>1?" em "+groups.join(" + "):"");
}
