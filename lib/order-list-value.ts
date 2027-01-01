import {fieldBillingAmount} from "./field-billing.ts";
type Source={total?:unknown;nfseValue?:unknown;nfseStatus?:unknown;noCharge?:unknown;fieldBilling?:unknown;certameId?:unknown;contractId?:unknown};
export type OrderListValue={amount:number|null;label:string;kind:"registered"|"confirmed"|"fiscal"|"review"|"missing"|"no-charge"|"contract"};
/** Financial amount already stored in the OS, never a lookup of catalog prices
 * or a claim of settlement. Unknown zero and conflicting evidence stay explicit. */
export function orderListValue(order:Source):OrderListValue{
 const total=fieldBillingAmount(order.total),fiscal=fieldBillingAmount(order.nfseValue);
 const billing=order.fieldBilling&&typeof order.fieldBilling==="object"&&!Array.isArray(order.fieldBilling)?order.fieldBilling as Record<string,unknown>:null;
 if(order.noCharge===true)return total!==null||fiscal!==null?{amount:null,label:"Conferir valor",kind:"review"}:{amount:null,label:"Sem cobrança",kind:"no-charge"};
 if(billing?.mode==="review"||total!==null&&fiscal!==null&&total!==fiscal)return {amount:null,label:"Conferir valor",kind:"review"};
 if(billing?.mode==="confirmed"){
  const amount=fieldBillingAmount(billing.amount);
  if(amount===null||(total??fiscal)!==amount)return {amount:null,label:"Conferir valor",kind:"review"};
  return {amount,label:"Confirmado na OS",kind:"confirmed"};
 }
 if(order.certameId||order.contractId)return {amount:total,label:"Valor contratual a conferir",kind:"contract"};
 if(total!==null)return {amount:total,label:"Registrado na OS",kind:"registered"};
 if(fiscal!==null&&["Autorizada","Emitida"].includes(String(order.nfseStatus)))return {amount:fiscal,label:"Valor da NFS-e",kind:"fiscal"};
 if(fiscal!==null)return {amount:null,label:"Conferir valor fiscal",kind:"review"};
 return {amount:null,label:"Não informado",kind:"missing"};
}
