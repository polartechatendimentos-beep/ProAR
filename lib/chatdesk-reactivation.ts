import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
type History={id:string;date:string;status:string;service:string};
type Item={phone:string;customerId?:string|null;customerName?:string;postSaleReviewAllowed?:boolean;history?:readonly History[];stage:string};
const normal=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function reactivationCandidates(items:readonly Item[],today:string,days=365){
 if(!validAgendaDate(today)||![180,365,730].includes(days))return [];
 const cutoff=shiftAgendaDate(today,-days);
 const groups=new Map<string,Item[]>();
 for(const item of items){if(!item.customerId)continue;const group=groups.get(item.customerId)??[];group.push(item);groups.set(item.customerId,group);}
 return [...groups.entries()].flatMap(([customerId,group])=>{
  if(group.some(item=>!item.postSaleReviewAllowed||!item.phone||item.phone!==group[0].phone||!["converted","lost","won"].includes(item.stage)))return [];
  const history=group.flatMap(item=>item.history??[]);
  if(history.some(order=>!validAgendaDate(order.date.slice(0,10))||!(/^(?:os )?(?:concluida|finalizada|cancelada)$/.test(normal(order.status)))))return [];
  const latest=history.filter(order=>/^(?:os )?(?:concluida|finalizada)$/.test(normal(order.status))).sort((a,b)=>b.date.localeCompare(a.date))[0];
  if(!latest||latest.date.slice(0,10)>cutoff)return [];
  return [{customerId,phone:group[0].phone,customerName:group[0].customerName||"Cliente",latest}];
 }).sort((a,b)=>a.latest.date.localeCompare(b.latest.date)||a.customerId.localeCompare(b.customerId));
}
