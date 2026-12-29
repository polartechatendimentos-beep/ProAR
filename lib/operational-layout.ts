import {candidateQuickSlots} from "./quick-schedule-local.ts";
import {closedAgendaOrder,validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
type LinkedRecord={id?:string;customerId?:string;name?:string;service?:string;date?:string;createdAt?:string;status?:string;value?:number;total?:number};
export function confirmedCustomerRecords<T extends LinkedRecord>(rows:readonly T[]|undefined,customerId:string){
 if(!rows||!customerId)return null;
 const linked=rows.filter(row=>row.customerId===customerId&&row.id);
 return {count:linked.length,latest:[...linked].sort((a,b)=>String(b.date||b.createdAt||"").localeCompare(String(a.date||a.createdAt||""))||String(b.id).localeCompare(String(a.id))).slice(0,3)};
}
type Staff={id:string;name:string;status?:string;employeeRole?:string;category?:string;accessProfile?:string;workdayStart?:string;workdayEnd?:string};
const fold=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("pt-BR");
export function technicianBoard<T extends AgendaOrder>(staff:readonly Staff[],orders:readonly T[],visible:readonly T[],day:string,today:string,synced:boolean,filtered:boolean,now=new Date()){
 const names=new Set(visible.map(order=>order.tech||"Técnico a definir"));
 if(!filtered)for(const person of staff)if(/^ativ[oa]$/.test(fold(person.status))&&/tecnic|instalad|mecanic|refriger|campo/.test(fold(person.employeeRole||person.category||person.accessProfile)))names.add(person.name);
 return [...names].filter(Boolean).sort((a,b)=>a.localeCompare(b,"pt-BR")).map(name=>{
  const rows=visible.filter(order=>(order.tech||"Técnico a definir")===name);
  const staffMatches=staff.filter(person=>fold(person.name)===fold(name));
  const person=staffMatches.length===1?staffMatches[0]:undefined;
  const dateOrders=orders.filter(order=>order.date===day&&(fold(order.tech)===fold(name)||Boolean(person&&(order.employeeId===person.id||order.techId===person.id)))&&!closedAgendaOrder(order)&&!/rascunho|encerrad|faturad/i.test(order.status));
  const occupied=dateOrders.length;
  const unknown=dateOrders.some(order=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(order.time)||!Number.isFinite(Number(order.estimatedDurationMinutes??order.durationMinutes))||Number(order.estimatedDurationMinutes??order.durationMinutes)<=0);
  // Scope is the full loaded agenda, never the filtered rows, and a known workday is mandatory.
  const weekday=validAgendaDate(day)?new Date(day+"T12:00:00Z").getUTCDay():0;
  const validClock=(time:unknown)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time??""));
  const known=Boolean(person&&synced&&validAgendaDate(day)&&day>=today&&weekday>0&&weekday<6&&!unknown&&validClock(person.workdayStart)&&validClock(person.workdayEnd)&&String(person.workdayEnd)>String(person.workdayStart)&&/^ativ[oa]$/.test(fold(person.status))&&/tecnic|instalad|mecanic|refriger|campo/.test(fold(person.employeeRole||person.category||person.accessProfile)));
  const slots=known?candidateQuickSlots([...orders],[person!],day,null,now,60,3).map(slot=>slot.time):[];
  return {name,rows,occupied,overdue:rows.filter(order=>order.date<today&&!closedAgendaOrder(order)).length,slots,known};
 });
}
