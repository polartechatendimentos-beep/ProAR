import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {dueVisitAlerts} from "./operational-alerts.ts";
import {createHash} from "node:crypto";
type Row=Record<string,unknown>;
export type OrderAlertCategory="today"|"upcoming"|"overdue";
type Signal={key:string;category:OrderAlertCategory};
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>text(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const timeFormat=/^([01]\d|2[0-3]):[0-5]\d$/;
const planned=/^(agendad[ao]|reagendad[ao]|cliente confirmado|tecnico a caminho|programad[ao]|abert[ao])$/;
const validKey=(key:string)=>/^[a-f0-9]{64}$/.test(key);
export function agendaPushSignals(payload:unknown,companyId:string,now:number):Signal[]{
 if(!payload||typeof payload!=="object"||!companyId||!Number.isFinite(now))throw Error("Agenda indisponível");
 const state=payload as Row;
 if(state._companyId!==companyId||!Array.isArray(state.serviceOrders))throw Error("Agenda não confirmada para esta empresa");
 const today=agendaToday(new Date(now)),civil=today+"T"+clock.format(new Date(now));
 const rows=state.serviceOrders.filter((value):value is Row=>Boolean(value&&typeof value==="object"&&!Array.isArray(value)));
 const idCounts=new Map<string,number>();
 for(const row of rows){const id=text(row.id);if(id)idCounts.set(id,(idCounts.get(id)||0)+1);}
 const result:Signal[]=[];
 const add=(category:OrderAlertCategory,id:string,date:string,time:string)=>result.push({category,key:createHash("sha256").update(JSON.stringify([category,companyId,id,date,time,category==="today"?today:""])).digest("hex")});
 for(const row of rows){
  const id=text(row.id),date=text(row.date),time=text(row.time),status=norm(row.status);
  if(!id||idCounts.get(id)!==1||!validAgendaDate(date)||!planned.test(status)||text(row.checkOutAt)||text(row.checkInAt))continue;
  if(date<today||(date===today&&timeFormat.test(time)&&date+"T"+time<civil)){
   add("overdue",id,date,time);continue;
  }
  if(date===today)add("today",id,date,time);
  if(timeFormat.test(time)&&dueVisitAlerts([{id,client:"",service:"",date,time,status:"Agendada",appointmentReminderHours:typeof row.appointmentReminderHours==="number"?row.appointmentReminderHours:undefined}],now).length)add("upcoming",id,date,time);
 }
 return result;
}
export function newAgendaPush(previous:readonly string[],current:readonly Signal[]){
 const seen=new Set(previous.filter(validKey)),counts={today:0,upcoming:0,overdue:0};
 for(const row of current){if(!validKey(row.key)||seen.has(row.key))continue;seen.add(row.key);counts[row.category]++;}
 return {counts,changed:counts.today+counts.upcoming+counts.overdue>0,keys:[...seen].slice(-2000)};
}
