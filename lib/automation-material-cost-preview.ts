import {financeCents} from "./automation-finance-overview.ts";
export type StockMovement={id?:unknown;serviceOrderId?:unknown;productId?:unknown;quantity?:unknown;kind?:unknown;unitCostReferenceCents?:unknown;costReferenceSource?:unknown};
export type CostProduct={id?:unknown;name?:unknown;cost?:unknown;unitOfMeasure?:unknown};
export type CostOrder={id?:unknown;status?:unknown};
const validId=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
function quantityMillis(v:unknown){
 if(typeof v!=="number"||!Number.isFinite(v))return null;
 const n=Math.round(v*1000);
 return Number.isSafeInteger(n)&&Math.abs(n)<=1000000000&&Math.abs(v*1000-n)<0.0001&&n!==0?n:null;
}
export function materialCostPreview(orders:readonly CostOrder[],products:readonly CostProduct[],movements:readonly StockMovement[],orderId:string){
 if(!validId(orderId)||orders.length>10000||products.length>10000||movements.length>50000)throw Error("Fonte ou seleção inválida.");
 const order=orders.filter(o=>o?.id===orderId);
 if(order.length!==1)throw Error("OS inexistente ou duplicada.");
 const ids=new Map<string,number>(),catalog=new Map<string,CostProduct[]>();
 for(const m of movements)if(validId(m?.id))ids.set(m.id,(ids.get(m.id)??0)+1);
 for(const p of products)if(validId(p?.id)){const found=catalog.get(p.id)??[];found.push(p);catalog.set(p.id,found);}
 const grouped=new Map<string,{netMillis:number;withdrawals:number;returns:number;invalid:boolean;referenceMillisCents:number;missingReference:number}>();
 let invalidMovements=0,unidentified=0,unsupported=0,tracked=0;
 for(const m of movements){
  if(m?.serviceOrderId!==orderId)continue;
  if(!validId(m.id)||! /^(OS-STOCK-|CONSUMPTION-)/.test(m.id)){unsupported++;continue;}
  tracked++;
  if(!validId(m.productId)){unidentified++;continue;}
  const g=grouped.get(m.productId)??{netMillis:0,withdrawals:0,returns:0,invalid:false,referenceMillisCents:0,missingReference:0};
  const q=quantityMillis(m.quantity);
  if(ids.get(m.id)!==1||q===null||!((q<0&&m.kind==="Saída")||(q>0&&m.kind==="Estorno"))){g.invalid=true;invalidMovements++;}
  else {g.netMillis-=q;if(q<0){g.withdrawals++;
   const ref=m.unitCostReferenceCents;
   const value=typeof ref==="number"&&Number.isSafeInteger(ref)&&ref>0&&ref<=100000000000&&m.costReferenceSource==="catalog_at_withdrawal"?-q*ref:null;
   if(value===null||!Number.isSafeInteger(value)||!Number.isSafeInteger(g.referenceMillisCents+value))g.missingReference++;
   else g.referenceMillisCents+=value;
  }else g.returns++;}
  grouped.set(m.productId,g);
 }
 let estimatedCents=0,pricedCount=0,unpricedCount=0,referenceCents=0,referencePricedCount=0;
 const rows=[...grouped].map(([productId,g])=>{
  const matches=catalog.get(productId)??[],p=matches.length===1?matches[0]:undefined,cost=financeCents(p?.cost);
  const status=g.invalid||!Number.isSafeInteger(g.netMillis)||g.netMillis<0?"inconsistent":g.netMillis===0?"returned":!p||cost===null||cost===0?"missing_cost":"estimated";
  const raw=status==="estimated"&&cost!==null?g.netMillis*cost:null;
  const estimate=raw!==null&&Number.isSafeInteger(raw)?Math.round(raw/1000):null;
  const finalStatus=status==="estimated"&&estimate===null?"inconsistent":status;
  if(estimate!==null){estimatedCents+=estimate;pricedCount++;}else if(finalStatus!=="returned")unpricedCount++;
  const referenceStatus=g.invalid||!Number.isSafeInteger(g.netMillis)||g.netMillis<0?"inconsistent":g.returns>0?"returns_review":g.missingReference>0||g.withdrawals===0?"missing_reference":"recorded";
  const recordedReferenceCents=referenceStatus==="recorded"?Math.round(g.referenceMillisCents/1000):null;
  if(recordedReferenceCents!==null){referenceCents+=recordedReferenceCents;referencePricedCount++;}
  return {referenceStatus,recordedReferenceCents,productId,name:typeof p?.name==="string"?p.name.slice(0,200):productId,unit:typeof p?.unitOfMeasure==="string"?p.unitOfMeasure.slice(0,30):null,netQuantity:g.invalid?null:g.netMillis/1000,withdrawals:g.withdrawals,returns:g.returns,unitCostCents:cost,estimatedCents:estimate,status:finalStatus};
 }).sort((a,b)=>a.productId.localeCompare(b.productId));
 if(!Number.isSafeInteger(estimatedCents)||!Number.isSafeInteger(referenceCents))throw Error("Total fora do limite seguro.");
 return {referenceCents,referencePricedCount,referenceComplete:tracked>0&&unsupported===0&&unidentified===0&&invalidMovements===0&&referencePricedCount===rows.length,orderId,orderStatus:typeof order[0].status==="string"?order[0].status:null,tracked,unsupported,unidentified,invalidMovements,pricedCount,unpricedCount,estimatedCents,rows:rows.slice(0,100),rowCount:rows.length,complete:tracked>0&&unsupported===0&&unidentified===0&&invalidMovements===0&&unpricedCount===0,valuation:"current_catalog" as const,historicalCost:false as const,persisted:false as const};
}
