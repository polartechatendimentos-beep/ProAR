import {agendaToday,validAgendaDate,shiftAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
import {recordedVisitMinutes} from "./agenda-visit-timing.ts";

import {FIELD_SERVICE_TYPES} from "./field-service-competencies.ts";
export const serviceTypes=FIELD_SERVICE_TYPES;
const DAY=86400000;
const normalized=(s:unknown)=>typeof s==="string"?s.trim().normalize("NFC").toLocaleLowerCase("pt-BR"):"";
const completed=(o:AgendaOrder)=>!/cancelad/i.test(o.status)&&/conclu[ií]d|finalizad/i.test(o.status);
const typeOf=(o:AgendaOrder)=>serviceTypes.find(t=>normalized(t)===normalized(o.serviceType));
function equipment(o:AgendaOrder){
 const ids=[...new Set([o.equipmentId,...(Array.isArray(o.equipmentIds)?o.equipmentIds:[])].filter((s):s is string=>typeof s==="string"&&Boolean(s.trim())).map(s=>s.trim()))];
 return ids.length===1?ids[0]:null;
}
const median=(sorted:number[])=>sorted.length%2?sorted[Math.floor(sorted.length/2)]:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;
export function fieldServiceHistory<T extends AgendaOrder>(companyId:string,orders:T[],start:string,end:string,now=Date.now()){
 if(!companyId||orders.some(o=>o.companyId&&o.companyId!==companyId))throw Error("Dados de outra empresa.");
 if(!validAgendaDate(start)||!validAgendaDate(end)||end<start||!Number.isFinite(now))throw Error("Período inválido.");
 const today=agendaToday(new Date(now)),historyStart=shiftAgendaDate(today,-89);
 const variants=new Map<string,Set<string>>();
 for(const o of orders){if(!o.id?.trim())continue;const values=variants.get(o.id)??new Set<string>();values.add(JSON.stringify([o.date,o.status,o.serviceType,o.customerId,equipment(o),o.checkInAt,o.checkOutAt]));variants.set(o.id,values);}
 const ambiguousIds=new Set([...variants].filter(([,values])=>values.size>1).map(([id])=>id));
 const seen=new Set<string>(),all:T[]=[];
 for(const o of orders){if(typeof o.id!=="string"||!o.id.trim()||ambiguousIds.has(o.id)||seen.has(o.id))continue;seen.add(o.id);all.push(o);}
 const history=new Map<string,{completed:number;durations:number[]}>();
 let unclassified=0;
 const groups=new Map<string,{order:T;start:number;end:number}[]>();
 let eligible=0,unlinked=0,unmeasured=0;
 for(const o of all){
  if(!completed(o))continue;
  const type=typeOf(o),actual=recordedVisitMinutes(o,now);
  if(validAgendaDate(o.date)&&o.date>=historyStart&&o.date<=today){
   if(!type)unclassified++;
   else {const row=history.get(type)??{completed:0,durations:[]};row.completed++;if(actual!==null)row.durations.push(actual);history.set(type,row);}
  }
  if(type!=="Manutenção corretiva")continue;
  const inPeriod=validAgendaDate(o.date)&&o.date>=start&&o.date<=end;
  const id=equipment(o),customer=typeof o.customerId==="string"?o.customerId.trim():"";
  if(!id||!customer){if(inPeriod)unlinked++;continue;}
  if(actual===null){if(inPeriod)unmeasured++;continue;}
  if(inPeriod)eligible++;
  const key=JSON.stringify([customer,id]),list=groups.get(key)??[];
  list.push({order:o,start:Date.parse(o.checkInAt!),end:Date.parse(o.checkOutAt!)});groups.set(key,list);
 }
 const returns:{previous:T;current:T;days:number}[]=[];
 for(const list of groups.values()){
  list.sort((a,b)=>a.start-b.start||a.end-b.end||a.order.id.localeCompare(b.order.id));
  let latest:typeof list[number]|undefined;
  for(const visit of list){
   if(latest&&visit.start<latest.end){if(visit.end>latest.end)latest=visit;continue;}
   if(latest&&visit.start>latest.end&&visit.start-latest.end<=30*DAY&&validAgendaDate(visit.order.date)&&visit.order.date>=start&&visit.order.date<=end)
    returns.push({previous:latest.order,current:visit.order,days:Math.round((visit.start-latest.end)/DAY*10)/10});
   latest=visit;
  }
 }
 returns.sort((a,b)=>Date.parse(b.current.checkInAt!)-Date.parse(a.current.checkInAt!));
 const estimates=serviceTypes.map(type=>{
  const row=history.get(type)??{completed:0,durations:[]},sorted=row.durations.sort((a,b)=>a-b),n=sorted.length;
  return {type,completed:row.completed,measured:n,medianMinutes:n>=5?Math.ceil(median(sorted)):null,planningMinutes:n>=5?Math.ceil(sorted[Math.ceil(n*.75)-1]/5)*5:null};
 });
 return {historyStart,today,ambiguous:ambiguousIds.size,estimates,unclassified,eligible,unlinked,unmeasured,returns};
}
