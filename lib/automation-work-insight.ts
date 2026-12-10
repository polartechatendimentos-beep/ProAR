import {normalizeWorkStatus,WORK_STATUSES,UNKNOWN_WORK_STATUS} from "./work-status.ts";
export type WorkMapInput={workId:string;name:string;updatedAt:unknown;units:unknown;unitCount:number};
const DAY=86400000;
const date=(v:unknown)=>typeof v==="string"&&v.trim()?Date.parse(v):NaN;
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
export function summarizeWorkMap(map:WorkMapInput,now:number,days:number){
 if(!Number.isFinite(now)||![7,14,30].includes(days))throw Error("Período inválido.");
 const units=Array.isArray(map.units)?map.units:[];
 const stages=WORK_STATUSES.map(status=>({status,total:0,stale:0}));
 let unknown=0,missingDate=0,completed=0,stale=0,notStarted=0,duplicate=0,invalid=0;
 const seen=new Set<string>();
 for(const raw of units){
  const u=object(raw);
  if(typeof u.id!=="string"||!u.id.trim()){invalid++;continue;}
  if(seen.has(u.id)){duplicate++;continue;}
  seen.add(u.id);
  const status=normalizeWorkStatus(u.status);
  if(status===UNKNOWN_WORK_STATUS){unknown++;continue;}
  const stage=stages.find(s=>s.status===status)!;
  stage.total++;
  if(status===WORK_STATUSES[7]){completed++;continue;}
  if(status===WORK_STATUSES[0])notStarted++;
  const updated=date(u.updatedAt);
  if(!Number.isFinite(updated)||updated>now){missingDate++;continue;}
  if(now-updated>days*DAY){stale++;stage.stale++;}
 }
 const known=seen.size-unknown;
 const count=Number.isSafeInteger(map.unitCount)&&map.unitCount>=units.length?map.unitCount:units.length;
 const incomplete=count>units.length||duplicate>0||invalid>0||unknown>0;
 const bottleneck=stages.slice(0,-1).filter(s=>s.stale>0).sort((a,b)=>b.stale-a.stale||b.total-a.total)[0]?.status??null;
 const updated=date(map.updatedAt);
 return {workId:map.workId,name:map.name,updatedAt:Number.isFinite(updated)&&updated<=now?new Date(updated).toISOString():null,sourceUnits:count,total:seen.size,known,unknown,duplicate,invalid,missingDate,completed,notStarted,inProgress:known-completed-notStarted,stale,completionPercent:!incomplete&&seen.size>0?Math.round(completed/seen.size*100):null,stages,bottleneck,truncated:count>units.length};
}
export type WorkInsight=ReturnType<typeof summarizeWorkMap>;
