import {financeCents,financeDay} from "./automation-finance-overview.ts";
import {materialCostPreview,type CostOrder,type CostProduct,type StockMovement} from "./automation-material-cost-preview.ts";
import type {LinkedTitle} from "./automation-linked-operational-result.ts";
const key=(v:unknown)=>typeof v==="string"&&v.trim()?v.trim():null;
export function orderMarginEvidence(orders:readonly CostOrder[],products:readonly CostProduct[],movements:readonly StockMovement[],titles:readonly LinkedTitle[],orderId:string){
 if(titles.length>10000)throw Error("Fonte acima do limite.");
 const material=materialCostPreview(orders,products,movements,orderId);
 const ids=new Map<string,number>(),origins=new Map<string,number>();
 for(const t of titles){if(!t)continue;const i=key(t.id),o=key(t.originKey);if(i)ids.set(i,(ids.get(i)??0)+1);if(o&&!/cancelad/i.test(String(t.status??"")))origins.set(o,(origins.get(o)??0)+1);}
 let revenueCents=0,payableCents=0,receiveCount=0,payCount=0,excluded=0,cancelled=0,undated=0;
 for(const t of titles){
  if(!t||t.serviceOrderId!==orderId)continue;
  if(/cancelad/i.test(String(t.status??""))){cancelled++;continue;}
  const i=key(t.id),o=key(t.originKey),v=financeCents(t.value),s=financeCents(t.settledValue??0),receive=t.transactionType==="Receber",pay=t.transactionType==="Pagar";
  const full=receive?"Recebida":"Paga",partial=receive?"Recebida parcialmente":"Paga parcialmente";
  const validStatus=t.status===full?s===v:t.status===partial?s!==null&&s>0&&v!==null&&s<v:["Em aberto","Vencida"].includes(String(t.status))&&s!==null&&v!==null&&s<v;
  if(!i||ids.get(i)!==1||(o&&origins.get(o)!==1)||(!receive&&!pay)||v===null||v<=0||s===null||s>v||!validStatus){excluded++;continue;}
  if(!financeDay(t.competenceDate))undated++;
  if(receive){revenueCents+=v;receiveCount++;}else{payableCents+=v;payCount++;}
 }
 const cancelledOrder=/cancelad/i.test(material.orderStatus??"");
 return {orderId,orderStatus:material.orderStatus,revenueCents,payableCents,receiveCount,payCount,excluded,cancelled,undated,cancelledOrder,materialCurrentCents:material.estimatedCents,materialCurrentComplete:material.complete,materialReferenceCents:material.referenceCents,materialReferenceComplete:material.referenceComplete,simulationAllowed:!cancelledOrder&&receiveCount>0&&excluded===0&&undated===0,persisted:false as const,profitValidated:false as const};
}
export type MarginInput={revenueCents:number;materials:number;labor:number;travel:number;otherVariable:number;overhead:number};
export function orderMarginScenario(input:MarginInput){
 const revenue=input.revenueCents;
 if(!Number.isSafeInteger(revenue)||revenue<=0||revenue>1000000000000000)throw Error("Receita nominal inválida.");
 const values=[input.materials,input.labor,input.travel,input.otherVariable,input.overhead].map(financeCents);
 if(values.some(v=>v===null))throw Error("Informe todos os custos com até duas casas decimais.");
 const [materials,labor,travel,otherVariable,overhead]=values as number[];
 const variableCents=materials+labor+travel+otherVariable,contributionCents=revenue-variableCents,afterOverheadCents=contributionCents-overhead;
 return {revenueCents:revenue,variableCents,contributionCents,contributionPercent:contributionCents/revenue*100,overheadCents:overhead,afterOverheadCents,afterOverheadPercent:afterOverheadCents/revenue*100,simulation:true as const,persisted:false as const,profitValidated:false as const};
}
