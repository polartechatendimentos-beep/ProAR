import {financeDay} from "./automation-finance-overview.ts";
import type {LaborOrder,LaborEmployee} from "./automation-field-cost-scenario.ts";
export type ProductivityOrder=LaborOrder&{date?:unknown};
const validId=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
function instant(v:unknown){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v))return null;
 const n=Date.parse(v);
 if(!Number.isFinite(n))return null;
 return new Date(n).toISOString()===v.replace(/(?:\.(\d{1,3}))?Z$/,(_,ms:string|undefined)=>"."+String(ms??"").padEnd(3,"0")+"Z")?n:null;
}
const dayFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
function localDay(n:number){
 const parts=dayFormatter.formatToParts(new Date(n)),part=(type:string)=>parts.find(p=>p.type===type)?.value;
 return part("year")+"-"+part("month")+"-"+part("day");
}
function unique<T extends {id?:unknown}>(rows:readonly T[]){
 const result=new Map<string,T>(),duplicates=new Set<string>();
 for(const r of rows){if(!r||!validId(r.id))continue;if(result.has(r.id)||duplicates.has(r.id)){result.delete(r.id);duplicates.add(r.id);}else result.set(r.id,r);}
 return result;
}
type Interval={start:number;end:number};
function timeSummary(intervals:Interval[]){
 const sorted=[...intervals].sort((a,b)=>a.start-b.start||a.end-b.end);
 let elapsedMs=0,unionMs=0,overlapCount=0,start:number|null=null,end=0;
 for(const t of sorted){elapsedMs+=t.end-t.start;if(start===null){start=t.start;end=t.end;}else if(t.start<end){overlapCount++;end=Math.max(end,t.end);}else{unionMs+=end-start;start=t.start;end=t.end;}}
 if(start!==null)unionMs+=end-start;
 return {elapsedMs,unionMs,overlapCount,overlapMs:elapsedMs-unionMs};
}
export function technicianProductivity(orders:readonly ProductivityOrder[],employees:readonly LaborEmployee[],from:string,to:string,now:string){
 const current=instant(now);
 if(current===null||!financeDay(from)||!financeDay(to)||from>to||to>localDay(current)||Date.parse(to)-Date.parse(from)>365*86400000||orders.length>10000||employees.length>10000)throw Error("Período ou fonte inválida.");
 const oi=unique(orders),ei=unique(employees);
 const groups=new Map<string,{employeeId:string;name:string;completed:number;invalidDuration:number;intervals:Interval[]}>();
 let completed=0,unassigned=0,invalidDuration=0,missingCompletionScheduled=0,missingCompletionUnknown=0,duplicateRows=0;
 for(const o of orders){
  if(!o||o.status!=="Concluída")continue;
  const end=instant(o.checkOutAt);
  if(end===null||end>current){
   if(financeDay(o.date)){if(o.date>=from&&o.date<=to)missingCompletionScheduled++;}
   else missingCompletionUnknown++;
   continue;
  }
  const day=localDay(end);if(day<from||day>to)continue;
  if(!validId(o.id)||!oi.has(o.id)){duplicateRows++;continue;}
  completed++;
  const start=instant(o.checkInAt),durationValid=start!==null&&end>start&&end-start<=86400000;
  if(!durationValid)invalidDuration++;
  const a=validId(o.employeeId)?o.employeeId:null,b=validId(o.techId)?o.techId:null,id=a??b;
  const employee=id&&!(a&&b&&a!==b)?ei.get(id):undefined;
  if(!id||!employee){unassigned++;continue;}
  const g=groups.get(id)??{employeeId:id,name:typeof employee.name==="string"&&employee.name.trim()?employee.name.slice(0,200):id,completed:0,invalidDuration:0,intervals:[]};
  g.completed++;
  if(durationValid&&start!==null)g.intervals.push({start,end});else g.invalidDuration++;
  groups.set(id,g);
 }
 const rows=[...groups.values()].map(g=>({employeeId:g.employeeId,name:g.name,completed:g.completed,invalidDuration:g.invalidDuration,measured:g.intervals.length,...timeSummary(g.intervals)})).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")||a.employeeId.localeCompare(b.employeeId));
 const total=rows.reduce((s,r)=>({measured:s.measured+r.measured,elapsedMs:s.elapsedMs+r.elapsedMs,unionMs:s.unionMs+r.unionMs,overlapCount:s.overlapCount+r.overlapCount,overlapMs:s.overlapMs+r.overlapMs}),{measured:0,elapsedMs:0,unionMs:0,overlapCount:0,overlapMs:0});
 return {from,to,today:localDay(current),completed,unassigned,invalidDuration,missingCompletionScheduled,missingCompletionUnknown,duplicateRows,assignedCount:completed-unassigned,technicianCount:rows.length,rows:rows.slice(0,200),...total,complete:unassigned===0&&invalidDuration===0&&missingCompletionScheduled===0&&missingCompletionUnknown===0&&duplicateRows===0&&total.overlapCount===0&&rows.length<=200,persisted:false as const};
}
