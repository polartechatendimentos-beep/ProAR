import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
type History={id:string;date:string;service:string;status:string;unit:string;equipment:string;pmocDue:string};
type Item={phone:string;customerId?:string|null;customerName?:string;postSaleReviewAllowed?:boolean;history?:readonly History[]};
const normal=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function maintenanceReview(items:readonly Item[],today:string,hygieneDays=180){
 if(!validAgendaDate(today)||![90,120,180,365].includes(hygieneDays))return [];
 const horizon=shiftAgendaDate(today,30);
 const rows=new Map<string,{phone:string;customerId:string;customerName:string;order:History;due:string;kind:"pmoc"|"hygiene";status:"overdue"|"today"|"upcoming"}>();
 const conflicting=new Set<string>();
 for(const item of items){
  if(!item.postSaleReviewAllowed||!item.customerId||!item.phone)continue;
  for(const order of item.history??[]){
   if(!order.id||!(/^(?:os )?(?:concluida|finalizada)$/.test(normal(order.status))))continue;
   const date=order.date.slice(0,10);
   const kind=validAgendaDate(order.pmocDue)?"pmoc":/\b(?:higienizacao|limpeza do ar)\b/.test(normal(order.service))&&validAgendaDate(date)&&date<=today?"hygiene":null;
   if(!kind)continue;
   const due=kind==="pmoc"?order.pmocDue:shiftAgendaDate(date,hygieneDays);
   if(due>horizon)continue;
   const key=order.id;
   const previous=rows.get(key);
   if(previous&&(previous.phone!==item.phone||previous.customerId!==item.customerId||previous.due!==due||previous.kind!==kind)){conflicting.add(key);continue;}
   if(!previous)rows.set(key,{phone:item.phone,customerId:item.customerId,customerName:item.customerName||"Cliente",order,due,kind,status:due<today?"overdue":due===today?"today":"upcoming"});
  }
 }
 return [...rows.values()].filter(row=>!conflicting.has(row.order.id)).sort((a,b)=>a.due.localeCompare(b.due)||a.order.id.localeCompare(b.order.id));
}
