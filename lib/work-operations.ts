import { normalizeWorkStatus, UNKNOWN_WORK_STATUS } from "./work-status.ts";

export type WorkStatusCount={status:string;count:number;progress:number};
export type WorkTodaySummary={total:number;completed:number;inProgress:number;notStarted:number;incidents:number;stale:number;missingDate:number;unknown:number;nextActions:WorkStatusCount[]};
export type WorkPriorityFilter="all"|"inProgress"|"notStarted"|"incidents"|"stale"|"missingDate";
type WorkUnit={status:string;updatedAt?:string;incidents?:unknown[]};
export const WORK_STALE_DAYS=7;
export function workUpdateState(house:WorkUnit, now=Date.now()):"complete"|"recent"|"stale"|"missingDate"{
 if(normalizeWorkStatus(house.status)==="SERVIÇO CONCLUÍDO")return "complete";
 const updated=Date.parse(house.updatedAt??"");
 if(!Number.isFinite(updated)||updated>now)return "missingDate";
 return now-updated>WORK_STALE_DAYS*86400000?"stale":"recent";
}
export function workMatchesPriority(house:WorkUnit,filter:WorkPriorityFilter,now=Date.now()){
 const status=normalizeWorkStatus(house.status);
 switch(filter){
  case "inProgress":return status!=="INÍCIO DE OBRA"&&status!=="SERVIÇO CONCLUÍDO"&&status!==UNKNOWN_WORK_STATUS;
  case "notStarted":return status==="INÍCIO DE OBRA";
  case "incidents":return Boolean(house.incidents?.length);
  case "stale":return workUpdateState(house,now)==="stale";
  case "missingDate":return workUpdateState(house,now)==="missingDate";
  default:return true;
 }
}
export function workPriorityGroups<T extends WorkUnit&{block:string}>(houses:T[],now=Date.now()){
 const groups=new Map<string,{block:string;status:string;stale:number;missingDate:number}>();
 for(const house of houses){
  const updateState=workUpdateState(house,now);
  if(updateState!=="stale"&&updateState!=="missingDate")continue;
  const status=normalizeWorkStatus(house.status);
  const key=JSON.stringify([house.block,status]);
  const group=groups.get(key)??{block:house.block,status,stale:0,missingDate:0};
  group[updateState]++;
  groups.set(key,group);
 }
 return [...groups.values()].sort((a,b)=>b.stale-a.stale||b.missingDate-a.missingDate||a.block.localeCompare(b.block,"pt-BR",{numeric:true})||a.status.localeCompare(b.status,"pt-BR"));
}
export function buildWorkTodaySummary<T extends WorkUnit>(houses:T[],progress:(status:string)=>number,now=Date.now()):WorkTodaySummary{
 const counts=new Map<string,number>();let completed=0,inProgress=0,notStarted=0,incidents=0,stale=0,missingDate=0,unknown=0;
 for(const house of houses){
  const status=normalizeWorkStatus(house.status);
  if(status==="SERVIÇO CONCLUÍDO")completed++;
  else if(status==="INÍCIO DE OBRA")notStarted++;
  else if(status===UNKNOWN_WORK_STATUS)unknown++;
  else inProgress++;
  incidents+=house.incidents?.length??0;
  const update=workUpdateState(house,now);
  if(update==="stale")stale++;
  if(update==="missingDate")missingDate++;
  // Historical aliases are one stage, not separate action cards.
  if(status!=="SERVIÇO CONCLUÍDO")counts.set(status,(counts.get(status)||0)+1);
 }
 const nextActions=[...counts.entries()].map(([status,count])=>({status,count,progress:progress(status)})).sort((a,b)=>b.progress-a.progress||b.count-a.count);
 return{total:houses.length,completed,inProgress,notStarted,incidents,stale,missingDate,unknown,nextActions};
}
export function workDailyLog<T extends {updatedAt?:string;history?:Array<{createdAt:string;responsible?:string;status:string;note?:string}>}>(houses:T[],date=new Date()){
 const formatter=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
 const key=formatter.format(date);
 return houses.flatMap((house,index)=>(house.history??[]).filter(h=>{const timestamp=Date.parse(h.createdAt);return Number.isFinite(timestamp)&&formatter.format(timestamp)===key;}).map(h=>({unit:index+1,...h}))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
}
