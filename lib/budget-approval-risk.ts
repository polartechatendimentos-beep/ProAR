import {quoteMarginWarnings} from "./catalog-operational-costs.ts";
import type {CatalogMarginInput} from "./catalog-margin-audit.ts";
type Row=Record<string,unknown>;
const n=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:0;
export const DEFAULT_DISCOUNT_LIMIT=10;
export function validDiscountLimit(value:unknown):value is number{return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100&&Math.abs(value*100-Math.round(value*100))<1e-6;}
const username=(v:unknown)=>String(v||"").trim().toLocaleLowerCase("pt-BR");
export function commercialDiscountLimit(employees:Row[],owner:unknown){
 const user=username(owner);if(!user)return DEFAULT_DISCOUNT_LIMIT;
 const matches=employees.filter(row=>username(row.employeeUsername)===user&&!/inativ|desligad|bloquead/i.test(String(row.status||"")));
 if(matches.length>1)return 0;const value=matches[0]?.employeeDiscountLimitPercent;
 return validDiscountLimit(value)?value:DEFAULT_DISCOUNT_LIMIT;
}
export function budgetApprovalRequirement(budget:Row,catalog:(CatalogMarginInput&{id:string})[],limit=DEFAULT_DISCOUNT_LIMIT){
 const raw=Array.isArray(budget.purchaseItems)?budget.purchaseItems as Row[]:[];
 const lines=raw.map(item=>({id:String(item.productId||item.id||""),quantity:n(item.quantity),unitPrice:n(item.unitValue),discountPercent:n(item.discountPercent)}));
 const valid=lines.length>0&&lines.every(row=>row.quantity>0&&row.unitPrice>=0&&row.discountPercent>=0&&row.discountPercent<=100);
 const discount=Math.max(0,n(budget.discount)),surcharge=Math.max(0,n(budget.surcharge)),value=n(budget.value);
 const gross=valid?lines.reduce((sum,row)=>sum+row.quantity*row.unitPrice,0):0;
 const lineDiscount=valid?lines.reduce((sum,row)=>sum+row.quantity*row.unitPrice*row.discountPercent/100,0):0;
 const discountPercent=Math.max(n(budget.discountPercent),gross>0?100*(lineDiscount+discount)/gross:0);
 const knownLoss=valid&&quoteMarginWarnings(lines,catalog,discount,surcharge).belowCost>0;
 const terms=JSON.stringify({lines,discount,surcharge,value});
 if(knownLoss)return {required:true,reason:"Orçamento contém item abaixo do equilíbrio estimado. Requer aprovação gerencial.",fingerprint:"budget-loss:"+terms,discountPercent,knownLoss};
 const ceiling=validDiscountLimit(limit)?limit:DEFAULT_DISCOUNT_LIMIT;
 if(discountPercent>ceiling+1e-8)return {required:true,reason:`Desconto comercial de ${discountPercent.toFixed(1)}% acima da alçada de ${ceiling.toFixed(2)}%.`,fingerprint:ceiling===DEFAULT_DISCOUNT_LIMIT?`budget-discount:${discountPercent.toFixed(4)}:value:${value.toFixed(2)}`:`budget-limit:${ceiling.toFixed(2)}:${username(budget.commercialPriceOwner)}:${terms}`,discountPercent,knownLoss};
 return {required:false,reason:"",fingerprint:"",discountPercent,knownLoss};
}
export function validBudgetConversionApproval(budget:Row,catalog:(CatalogMarginInput&{id:string})[],approvals:Row[],limit=DEFAULT_DISCOUNT_LIMIT){
 const risk=budgetApprovalRequirement(budget,catalog,limit);
 if(!risk.required&&budget.approvalRequired!==true)return true;
 return approvals.some(row=>row.sourceModule==="Orçamentos"&&row.sourceId===budget.id&&row.status==="Aprovado"&&typeof row.decidedBy==="string"&&row.decidedBy.trim().length>0&&(!risk.required||row.controlFingerprint===risk.fingerprint));
}
