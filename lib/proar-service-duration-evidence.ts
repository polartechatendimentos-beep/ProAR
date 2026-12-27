import {agendaToday,shiftAgendaDate} from "./agenda-calendar.ts";
import {recordedVisitMinutes} from "./agenda-visit-timing.ts";
import type {ActionRow} from "./chatdesk-actions.ts";

export type ServiceDurationEvidence={completed:number;measured:number;medianMinutes:number|null;planningMinutes:number|null;status:"insufficient"|"outside_range"|"review"};
const normalized=(value:unknown)=>typeof value==="string"?value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim():"";
const isRecord=(value:unknown):value is ActionRow=>Boolean(value&&typeof value==="object"&&!Array.isArray(value));
const idOk=(value:unknown):value is string=>typeof value==="string"&&value.length>0&&value===value.trim();
/** Advisory only: use an exact service ID, a single service and one unit per OS.
 * No customer details, no inference from name, scheduled duration or incomplete logs.
 * Source is already tenant-scoped; reject contradictory tenant metadata. */
export function serviceDurationEvidence(companyId:string,serviceIds:readonly string[],orders:readonly ActionRow[],now=new Date()):Map<string,ServiceDurationEvidence>{
 const result=new Map<string,ServiceDurationEvidence>();
 if(!companyId||!Number.isFinite(now.getTime())||orders.some(o=>o.companyId!==undefined&&o.companyId!==companyId))return result;
 const today=agendaToday(now),from=shiftAgendaDate(today,-89);
 const counts=new Map<unknown,number>();for(const o of orders)counts.set(o.id,(counts.get(o.id)??0)+1);
 const samples=new Map<string,{completed:number;minutes:number[]}>();
 for(const id of serviceIds)if(idOk(id))samples.set(id,{completed:0,minutes:[]});
 for(const o of orders){
  if(!idOk(o.id)||counts.get(o.id)!==1||!["concluido","concluida","finalizado","finalizada","faturado","faturada","encerrado","encerrada"].includes(normalized(o.status)))continue;
  if(!Array.isArray(o.catalogItems)||!o.catalogItems.every(isRecord)||o.catalogItems.length!==1)continue;
  const item=o.catalogItems[0];if(normalized(item.kind)!=="servico"||item.quantity!==1||!idOk(item.id))continue;
  if(Array.isArray(o.equipmentIds)&&new Set(o.equipmentIds.filter(idOk)).size>1)continue;
  const bucket=samples.get(item.id);if(!bucket)continue;
  // Use checkout date when proven, otherwise a recorded completion date merely
  // counts towards coverage; it does not become a duration measurement.
  const a=typeof o.checkInAt==="string"?o.checkInAt:undefined,b=typeof o.checkOutAt==="string"?o.checkOutAt:undefined;
  const actual=recordedVisitMinutes({id:o.id,date:"",status:String(o.status),checkInAt:a,checkOutAt:b},now.getTime());
  const completion=actual!==null?b:typeof o.completedAt==="string"?o.completedAt:undefined;
  if(!completion||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(completion))continue;
  const stamp=Date.parse(completion);if(!Number.isFinite(stamp)||stamp>now.getTime())continue;
  const day=agendaToday(new Date(stamp));if(day<from||day>today)continue;
  bucket.completed++;
  if(actual!==null)bucket.minutes.push(actual);
 }
 for(const [id,sample] of samples){
  const sorted=sample.minutes.sort((a,b)=>a-b),n=sorted.length;
  const enough=n>=5&&n/sample.completed>=.7;
  const middle=enough?Math.ceil(n%2?sorted[Math.floor(n/2)]:(sorted[n/2-1]+sorted[n/2])/2):null;
  const p75=enough?Math.ceil(sorted[Math.ceil(n*.75)-1]/5)*5:null;
  const inRange=p75!==null&&p75>=15&&p75<=480;
  result.set(id,{completed:sample.completed,measured:n,medianMinutes:middle,planningMinutes:inRange?p75:null,status:!enough?"insufficient":inRange?"review":"outside_range"});
 }
 return result;
}
