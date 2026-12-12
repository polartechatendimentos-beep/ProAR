import {financeOverview,type FinanceTitle} from "./automation-finance-overview.ts";
import {previewCompetenceResult,type ResultTitle} from "./automation-competence-result.ts";
export const receiptClasses=["operating","other","non_result"] as const;
export const paymentClasses=["deductions","variable","fixed","financial","income_tax","non_result"] as const;
export type ReceiptClass=typeof receiptClasses[number];
export type PaymentClass=typeof paymentClasses[number];
type Group={category:string|null;receiveCents:number;payCents:number};
export type Mapping={receive:ReceiptClass|"";pay:PaymentClass|""};
export function managerialDreScenario(groups:readonly Group[],mapping:readonly Mapping[]){
 if(groups.length===0||groups.length>100||groups.length!==mapping.length)throw Error("Classifique todas as categorias elegíveis.");
 const receive:Record<ReceiptClass,number>={operating:0,other:0,non_result:0};
 const pay:Record<PaymentClass,number>={deductions:0,variable:0,fixed:0,financial:0,income_tax:0,non_result:0};
 const categories=new Set<string|null>();
 for(let i=0;i<groups.length;i++){
  const g=groups[i],m=mapping[i];
  if(categories.has(g.category)||![g.receiveCents,g.payCents].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000000000))throw Error("Categoria ou valor inconsistente.");
  categories.add(g.category);
  if(g.receiveCents>0){if(!receiptClasses.includes(m.receive as ReceiptClass))throw Error("Classifique todos os recebíveis.");receive[m.receive as ReceiptClass]+=g.receiveCents;}
  if(g.payCents>0){if(!paymentClasses.includes(m.pay as PaymentClass))throw Error("Classifique todos os pagamentos.");pay[m.pay as PaymentClass]+=g.payCents;}
 }
 if(![...Object.values(receive),...Object.values(pay)].every(Number.isSafeInteger))throw Error("Total fora do limite.");
 const netRevenue=receive.operating-pay.deductions,contribution=netRevenue-pay.variable,operatingResult=contribution-pay.fixed,preTax=operatingResult+receive.other-pay.financial,result=preTax-pay.income_tax;
 if(![netRevenue,contribution,operatingResult,preTax,result].every(Number.isSafeInteger))throw Error("Total fora do limite.");
 return {receive,pay,netRevenue,contribution,operatingResult,preTax,result,contributionPercent:netRevenue>0?contribution/netRevenue*100:null,simulation:true as const,persisted:false as const,accountingDre:false as const};
}
export function executiveSnapshot(titles:readonly (FinanceTitle&ResultTitle)[],today:string,from:string,to:string){
 const f=financeOverview(titles,today),r=previewCompetenceResult(titles,from,to);
 return {today,from,to,portfolio:{receiveCents:f.receive.cents,payCents:f.pay.cents,overdueReceiveCents:f.receive.overdueCents,overduePayCents:f.pay.overdueCents,overdueReceivePercent:f.receive.cents>0?f.receive.overdueCents/f.receive.cents*100:null,excluded:f.excluded,undatedCount:f.receive.undatedCount+f.pay.undatedCount,complete:f.complete},competence:r,canClassify:r.complete&&r.categoryCount>0&&r.categoryCount<=100,persisted:false as const};
}
