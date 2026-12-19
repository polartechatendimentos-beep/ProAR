import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
type Contract={id:string;customerId:string;number:string;title:string;startDate:string;endDate:string;status:string;responsible:string};
type Obligation={id:string;contractId:string;dueDate:string;status:string};
export function contractRenewalInsights<T extends Contract>(contracts:T[],obligations:Obligation[],today:string,days:number){
 if(!validAgendaDate(today)||![30,60,90].includes(days))throw Error("Período inválido.");
 const until=shiftAgendaDate(today,days),counts=new Map<string,number>(),obIds=new Map<string,number>();for(const c of contracts)counts.set(c.id,(counts.get(c.id)??0)+1);for(const o of obligations)obIds.set(o.id,(obIds.get(o.id)??0)+1);
 let invalid=0,expired=0,due=0,future=0;
 const rows:{contract:T;daysLeft:number;pending:number;overdue:number;invalidObligations:number}[]=[];
 for(const c of contracts){
  if(c.status!=="active")continue;
  if(!c.id||counts.get(c.id)!==1||!validAgendaDate(c.startDate)||!validAgendaDate(c.endDate)||c.endDate<c.startDate){invalid++;continue;}
  if(c.startDate>today){future++;continue;}
  if(c.endDate>until)continue;
  const daysLeft=Math.round((Date.parse(c.endDate)-Date.parse(today))/86400000);
  if(daysLeft<0)expired++;else due++;
  const linked=obligations.filter(o=>o.contractId===c.id&&o.status==="pending");
  const valid=linked.filter(o=>o.id&&obIds.get(o.id)===1&&validAgendaDate(o.dueDate));
  rows.push({contract:c,daysLeft,pending:valid.length,overdue:valid.filter(o=>o.dueDate<today).length,invalidObligations:linked.length-valid.length});
 }
 rows.sort((a,b)=>a.daysLeft-b.daysLeft||a.contract.number.localeCompare(b.contract.number,"pt-BR"));
 return {expired,due,invalid,future,rows,partial:contracts.length>=500||obligations.length>=1000};
}
