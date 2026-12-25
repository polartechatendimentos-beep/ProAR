import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {dueVisitAlerts} from "./operational-alerts.ts";
type Row=Record<string,unknown>;
export type OrderAlertCategory="today"|"upcoming"|"overdue";
export type AgendaOrderNotice={id:string;date:string;time:string;client:string;service:string;categories:OrderAlertCategory[]};
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>text(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const timeFormat=/^([01]\d|2[0-3]):[0-5]\d$/;
const planned=/^(agendad[ao]|reagendad[ao]|cliente confirmado|tecnico a caminho|programad[ao]|abert[ao])$/;

export function agendaOrderNotices(input:readonly unknown[],now:number):AgendaOrderNotice[]{
 if(!Number.isFinite(now))return [];
 const today=agendaToday(new Date(now)),civil=today+"T"+clock.format(new Date(now));
 const rows=input.filter((value):value is Row=>Boolean(value&&typeof value==="object"&&!Array.isArray(value)));
 const idCounts=new Map<string,number>();
 for(const row of rows){const id=text(row.id);if(id)idCounts.set(id,(idCounts.get(id)||0)+1);}
 const result:AgendaOrderNotice[]=[];
 for(const row of rows){
  const id=text(row.id),date=text(row.date),time=text(row.time),status=norm(row.status);
  if(!id||idCounts.get(id)!==1||!validAgendaDate(date)||!planned.test(status)||text(row.checkOutAt)||text(row.checkInAt))continue;
  const categories:OrderAlertCategory[]=[];
  if(date<today||(date===today&&timeFormat.test(time)&&date+"T"+time<civil))categories.push("overdue");
  else {
   if(date===today)categories.push("today");
   if(timeFormat.test(time)&&dueVisitAlerts([{id,client:"",service:"",date,time,status:"Agendada",appointmentReminderHours:typeof row.appointmentReminderHours==="number"?row.appointmentReminderHours:undefined}],now).length)categories.push("upcoming");
  }
  if(categories.length)result.push({id,date,time:timeFormat.test(time)?time:"",client:text(row.client)||"Cliente não informado",service:text(row.service),categories});
 }
 return result.sort((a,b)=>Number(b.categories.includes("overdue"))-Number(a.categories.includes("overdue"))||a.date.localeCompare(b.date)||((a.time||"99:99").localeCompare(b.time||"99:99"))||a.id.localeCompare(b.id));
}
export function countAgendaNotices(rows:readonly AgendaOrderNotice[]){
 return {unique:rows.length,today:rows.filter(row=>row.categories.includes("today")).length,upcoming:rows.filter(row=>row.categories.includes("upcoming")).length,overdue:rows.filter(row=>row.categories.includes("overdue")).length};
}
