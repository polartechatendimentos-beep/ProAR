import {calculateCatalogPrice,catalogMarkupDetails,type CostLine,type PriceScenario} from "./catalog-cost-engine.ts";
export type CatalogMarginInput={cost?:number;value?:number;costLines?:CostLine[];costTaxPercent?:number;costMarginPercent?:number;costCardFeePercent?:number;costExpensePercent?:number};
export type MarginState="missing-cost"|"missing-price"|"below-cost"|"review"|"below-target"|"healthy";
export const marginLabels:Record<MarginState,string>={"missing-cost":"Custo não informado","missing-price":"Preço não informado","below-cost":"Abaixo do custo / equilíbrio","review":"Revisar composição","below-target":"Abaixo da margem-alvo","healthy":"Dentro da margem-alvo"};
export type MarginAudit={state:MarginState;reason:string;cost:number|null;price:number|null;grossMargin:number|null;estimatedMargin:number|null;suggested:number|null;minimum:number|null};
const positive=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0;
const percentage=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<100;
export function auditCatalogMargin(item:CatalogMarginInput):MarginAudit{
 const cost=positive(item.cost)?item.cost:null,price=positive(item.value)?item.value:null;
 const initial={cost,price,grossMargin:cost!==null&&price!==null?100*(price-cost)/price:null,estimatedMargin:null,suggested:null,minimum:null};
 if(cost===null)return {...initial,state:"missing-cost",reason:"Sem custo positivo registrado; margem não pode ser calculada."};
 if(price===null)return {...initial,state:"missing-price",reason:"Sem preço de venda positivo registrado."};
 if(price<cost)return {...initial,state:"below-cost",reason:"O preço já é menor que o custo registrado, antes de impostos e taxas."};
 if(!percentage(item.costTaxPercent)||!percentage(item.costMarginPercent)||!percentage(item.costCardFeePercent)||!percentage(item.costExpensePercent))return {...initial,state:"review",reason:"Configure todos os percentuais; margem bruta não é lucro líquido."};
 const scenario:PriceScenario={taxPercent:item.costTaxPercent,marginPercent:item.costMarginPercent,cardFeePercent:item.costCardFeePercent,expensePercent:item.costExpensePercent};
 try {
  if(Array.isArray(item.costLines)&&item.costLines.length){const composition=calculateCatalogPrice(item.costLines,scenario);if(Math.abs(composition.cost-cost)>0.011)return {...initial,state:"review",reason:"O custo registrado difere da composição. Confirme qual valor está atualizado."};}
  const priceResult=calculateCatalogPrice([{id:"registered",label:"Custo registrado",category:"other",quantity:1,unitCost:cost}],scenario);
  const detail=catalogMarkupDetails(priceResult,scenario,price);
  if(priceResult.suggestedPrice===null||detail.minimumPrice===null||detail.currentMarginPercent===null)return {...initial,state:"review",reason:"Percentuais inviabilizam o preço; revise a composição."};
  const state=price<detail.minimumPrice?"below-cost":price<priceResult.suggestedPrice?"below-target":"healthy";
  return {...initial,state,reason:state==="below-cost"?"Preço abaixo do ponto de equilíbrio estimado.":state==="below-target"?"Preço não cobre a margem desejada.":"Preço cobre os percentuais e a margem cadastrados.",estimatedMargin:detail.currentMarginPercent,suggested:priceResult.suggestedPrice,minimum:detail.minimumPrice};
 }catch{return {...initial,state:"review",reason:"Composição inválida; confira valores e percentuais."};}
}
