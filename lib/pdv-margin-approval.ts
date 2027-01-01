import {budgetApprovalRequirement} from "./budget-approval-risk.ts";
import type {CatalogMarginInput} from "./catalog-margin-audit.ts";
type Row=Record<string,unknown>;
type Catalog=CatalogMarginInput&{id:string};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v:[];
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?Math.round(v*100):0;
export function pdvMarginTerms(sale:Row){
 const lines=rows(sale.purchaseItems).map(item=>[String(item.productId||item.id||""),item.quantity,item.unitValue,item.priceOverride===true,item.priceOverride===true?item.catalogUnitValue??null:null]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
 return JSON.stringify([sale.value??null,sale.priceTable||"Padrão",sale.customerId||"",sale.structureId||"",lines]);
}
export function pdvMarginRequirement(sale:Row,catalog:Catalog[]){
 const items=rows(sale.purchaseItems);
 const subtotal=items.reduce((sum,item)=>sum+cents(Number(item.quantity)*Number(item.unitValue)),0);
 const discount=Math.max(0,subtotal-cents(sale.value));
 // Server uses canonical catalog references for manual price reductions,
 // rather than trusting the browser's declared override reference.
 const overridden=items.reduce((sum,item)=>item.priceOverride===true&&typeof item.catalogUnitValue==="number"?sum+Math.max(0,cents((item.catalogUnitValue-Number(item.unitValue))*Number(item.quantity))):sum,0);
 const denominator=subtotal+overridden;
 const discountPercent=denominator>0?(discount+overridden)/denominator*100:0;
 const result=budgetApprovalRequirement({purchaseItems:items,value:sale.value,discount:discount/100,discountPercent},catalog,100);
 return {...result,reason:result.reason.replace(/^Orçamento/,"Venda"),fingerprint:result.required?"pdv-margin:"+JSON.stringify([pdvMarginTerms(sale),result.fingerprint]):""};
}
export const pdvMarginReason=(value:unknown)=>{
 if(typeof value!=="string")return null;
 const reason=value.replace(/\s+/g," ").trim();
 return reason.length>=10&&reason.length<=240?reason:null;
};
