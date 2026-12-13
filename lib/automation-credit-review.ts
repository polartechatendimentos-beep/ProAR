import {financeCents,financeDay,type FinanceTitle} from "./automation-finance-overview.ts";
export type CreditCustomer={id?:unknown;name?:unknown;creditLimit?:unknown;balancePosted?:unknown;financialStatus?:unknown};
export function customerCreditReview(customers:readonly CreditCustomer[],titles:readonly FinanceTitle[],today:string,customerId:string,proposedCents:number){
 if(!financeDay(today)||customers.length>10000||titles.length>10000||!customerId||!Number.isSafeInteger(proposedCents)||proposedCents<0||proposedCents>100000000000)throw Error("Consulta inválida.");
 const matches=customers.filter(c=>c?.id===customerId);
 if(matches.length!==1)throw Error("Cliente inexistente ou duplicado.");
 const c=matches[0],limit=financeCents(c.creditLimit??0),posted=financeCents(c.balancePosted??0);
 const ids=new Map<string,number>();
 for(const t of titles)if(typeof t?.id==="string"&&t.id.trim())ids.set(t.id,(ids.get(t.id)??0)+1);
 let openCents=0,overdueCents=0,openCount=0,undatedCount=0,excluded=0,unlinked=0;
 for(const t of titles){
  if(!t||t.transactionType==="Pagar"||(typeof t.status==="string"&&/cancelad/i.test(t.status)))continue;
  const status=String(t.status??""),v=financeCents(t.value),s=financeCents(t.settledValue??0);
  if(t.transactionType==="Receber"&&status==="Recebida"&&v!==null&&s===v&&v>0)continue;
  if(typeof t.customerId!=="string"||!t.customerId.trim()){unlinked++;continue;}
  if(t.customerId!==customerId)continue;
  if(typeof t.id!=="string"||!t.id.trim()||ids.get(t.id)!==1||t.transactionType!=="Receber"||v===null||s===null||v<=s||!["Em aberto","Recebida parcialmente","Vencida"].includes(status)){excluded++;continue;}
  const residual=v-s;openCents+=residual;openCount++;
  const due=t.dueDate??t.date;
  if(!financeDay(due))undatedCount++;else if(due<today)overdueCents+=residual;
 }
 // Posted balance may overlap open titles; do not sum or assume independence.
 const projectedCents=openCents+proposedCents;
 const scenarioAvailableCents=limit!==null&&limit>0?Math.max(0,limit-projectedCents):null;
 const blocked=c.financialStatus==="Bloqueado";
 const status=blocked?"blocked":limit===null||posted===null||excluded>0||unlinked>0||undatedCount>0?"review":limit===0?"no_limit":projectedCents>limit?"over_limit":"review";
 return {simulation:true as const,persisted:false as const,authorized:false as const,customerId,limitCents:limit,postedCents:posted,openCents,overdueCents,openCount,undatedCount,excluded,unlinked,proposedCents,projectedCents,scenarioAvailableCents,status,financialStatus:typeof c.financialStatus==="string"?c.financialStatus:null};
}
