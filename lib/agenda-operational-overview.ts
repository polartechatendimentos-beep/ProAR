import {validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
import type {FieldTechnician} from "./field-service-competencies.ts";
export type AgendaTeamMember=FieldTechnician&{workdayStart?:string;workdayEnd?:string;employeeAbsences?:{from:string;to:string}[]};
const norm=(s:unknown)=>String(s??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
const id=(s:unknown)=>typeof s==="string"?s.trim():"";
const inScope=(s:{companyId?:unknown},company:string)=>!s.companyId||s.companyId===company;
const closed=(o:AgendaOrder)=>/cancelad|conclu[ií]d|finalizad|encerrad|faturad/i.test(o.status);
const draft=(o:AgendaOrder)=>/rascunho/i.test(o.status);
const minute=(t:unknown)=>typeof t==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
export const agendaMinuteLabel=(n:number)=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
const uniqueById=<T extends {id:string}>(rows:T[],value:string)=>rows.filter(row=>row.id===value).length===1;
export function quickCustomer<T extends AgendaOrder>(company:string,order:T|undefined,customers:Record<string,unknown>[],orders:T[],canContact:boolean){
 if(!company||!order||!inScope(order,company)||!id(order.id)||!uniqueById(orders,order.id)||!id(order.customerId))return null;
 const matches=customers.filter(c=>c.id===order.customerId);
 if(matches.length!==1||!inScope(matches[0],company))return null;
 const c=matches[0];
 const linked=orders.filter(o=>inScope(o,company)&&o.customerId===order.customerId&&id(o.id)&&uniqueById(orders,o.id)&&!draft(o));
 const records=linked.filter(o=>o.id!==order.id);
 const active=records.filter(o=>!closed(o)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const history=records.filter(o=>closed(o)&&!/cancelad/i.test(o.status)).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
 const equipmentIds=[...new Set(linked.flatMap(o=>[o.equipmentId,...(Array.isArray(o.equipmentIds)?o.equipmentIds:[])].map(id).filter(Boolean)))];
 return {name:id(c.name)||order.client,address:order.address,phone:canContact?id(c.whatsapp)||id(c.phone):"",active,history,equipmentCount:equipmentIds.length};
}
export function agendaConfirmation(order:AgendaOrder){
 const v=norm(order.appointmentConfirmation);
 if(["confirmada","confirmado","cliente confirmou"].includes(v))return {label:"Confirmada",tone:"emerald"};
 if(["reagendar","reagendamento solicitado","solicitou reagendamento","remarcar"].includes(v))return {label:"Reagendamento solicitado",tone:"amber"};
 if(["recusada","recusado","cancelamento solicitado"].includes(v))return {label:"Retorno necessário",tone:"rose"};
 return {label:"Sem confirmação registrada",tone:"neutral"};
}
export function dailyTeamSchedule<T extends AgendaOrder>(company:string,day:string,staff:AgendaTeamMember[],orders:T[],customers:Record<string,unknown>[],synced:boolean){
 if(!company||!validAgendaDate(day)||orders.some(o=>!inScope(o,company)))return [];
 const dayRows=orders.filter(o=>o.date===day&&!closed(o)&&!draft(o));
 const weekend=[0,6].includes(new Date(day+"T12:00:00Z").getUTCDay());
 return staff.filter(s=>norm(s.status)==="ativo"&&id(s.id)&&id(s.name)&&uniqueById(staff,s.id)&&staff.filter(x=>norm(x.name)===norm(s.name)).length===1).map(s=>{
  const assigned=orders.filter(o=>!closed(o)&&!draft(o)&&(o.date===day||!validAgendaDate(o.date))&&(o.employeeId===s.id||o.techId===s.id||norm(o.tech)===norm(s.name)));
  let uncertain=false;
  const entries=assigned.filter(o=>o.date===day).map(o=>{
   const start=minute(o.time),duration=o.estimatedDurationMinutes??o.durationMinutes;
   const end=start!==null&&typeof duration==="number"&&Number.isInteger(duration)&&duration>0&&start+duration<=1440?start+duration:null;
   const exact=(!o.employeeId||o.employeeId===s.id)&&(!o.techId||o.techId===s.id)&&norm(o.tech)===norm(s.name)&&uniqueById(orders,o.id);
   if(!exact||start===null||end===null)uncertain=true;
   const matches=customers.filter(c=>id(c.id)&&c.id===o.customerId&&inScope(c,company));
   const c=matches.length===1?matches[0]:null;
   const region=c&&id(c.city)&&/^[A-Z]{2}$/.test(id(c.state))&&norm(c.address)&&norm(c.address)===norm(o.address)?id(c.city)+" / "+id(c.state):"Região não confirmada";
   return {order:o,start,end,region,conflict:false};
  }).sort((a,b)=>(a.start??1441)-(b.start??1441));
  if(assigned.length!==entries.length)uncertain=true;
  let conflict=false;
  for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){const a=entries[i],b=entries[j];if(a.start!==null&&a.end!==null&&b.start!==null&&b.end!==null&&a.start<b.end&&b.start<a.end){a.conflict=b.conflict=conflict=true;}}
  const start=minute(s.workdayStart),end=minute(s.workdayEnd);
  const absent=(s.employeeAbsences??[]).some(a=>validAgendaDate(a.from)&&validAgendaDate(a.to||a.from)&&a.from<=day&&day<=(a.to||a.from));
  const badAbsence=(s.employeeAbsences??[]).some(a=>!validAgendaDate(a.from)||!validAgendaDate(a.to||a.from)||(a.to||a.from)<a.from);
  const gaps:{from:number;to:number}[]=[];
  if(synced&&!weekend&&!absent&&!badAbsence&&!uncertain&&!conflict&&start!==null&&end!==null&&start<end){
   let cursor=start;
   for(const entry of entries){const a=Math.max(start,entry.start!),b=Math.min(end,entry.end!);if(b<=start||a>=end)continue;if(a>cursor)gaps.push({from:cursor,to:a});cursor=Math.max(cursor,b);}
   if(cursor<end)gaps.push({from:cursor,to:end});
  }
  const state=!synced?"Base não sincronizada":absent?"Indisponível no cadastro":weekend?"Jornada do fim de semana não confirmada":badAbsence||uncertain?"Dados incompletos":conflict?"Conflito de horário":start===null||end===null||start>=end?"Jornada não informada":"Intervalos entre OS";
  return {id:s.id,name:s.name,entries,gaps,state,conflict,absent,unassigned:dayRows.filter(o=>!o.employeeId&&!o.techId&&!norm(o.tech)).length};
 });
}
