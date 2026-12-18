import {financeDay} from "./automation-finance-overview.ts";
import {validServiceCompetencies} from "./field-service-competencies.ts";
import {learnedLocations,locationKey,plausibleRouteAddress,routeTravel} from "./route-travel-estimate.ts";
type Row=Record<string,unknown>;
export const ref=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
export const txt=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
export function uniqueRows(rows:readonly Row[]){
 const counts=new Map<string,number>();for(const r of rows)if(r&&ref(r.id))counts.set(r.id,(counts.get(r.id)??0)+1);
 return rows.filter(r=>r&&ref(r.id)&&counts.get(r.id)===1);
}
const minute=(v:unknown)=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
const interval=(r:Row)=>{const start=minute(r.time),d=r.estimatedDurationMinutes;return start!==null&&typeof d==="number"&&Number.isInteger(d)&&d>0&&start+d<=1440?{start,end:start+d}:null;};
export const technicianRef=(r:Row)=>{const a=ref(r.employeeId)?r.employeeId:null,b=ref(r.techId)?r.techId:null;return a&&b&&a!==b?null:a??b;};
export function expiryState(d:Row,today:string,limit:string){
 if(d.status==="Pendente")return "pending";
 if(d.status==="Vencido")return "expired";
 if(!financeDay(d.expiresAt))return "undated";
 if(d.expiresAt<today)return "expired";
 if(d.expiresAt<=limit)return "due";
 return "recorded";
}
export function workforceReview(staff:readonly Row[],orders:readonly Row[],day:string,today:string){
 if(!financeDay(day)||!financeDay(today)||day<today||staff.length>10000||orders.length>10000)throw Error("Data ou fonte inválida.");
 const end=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10),employees=uniqueRows(staff),validOrders=uniqueRows(orders),active=employees.filter(e=>e.status==="Ativo"),ids=new Set(active.map(e=>e.id));
 const scheduled=validOrders.filter(o=>o.status==="Agendada"&&o.date===day),unknownAssignments=scheduled.filter(o=>!ids.has(technicianRef(o))).length;
 const byTech=new Map<string,Row[]>();for(const o of scheduled){const id=technicianRef(o);if(id&&ids.has(id)){const a=byTech.get(id)??[];a.push(o);byTech.set(id,a);}}
 const rows=active.map(e=>{
  const id=e.id as string,docs=Array.isArray(e.employeeDocuments)?e.employeeDocuments.filter(x=>x&&typeof x==="object") as Row[]:[],eligible=uniqueRows(docs);
  const credentials=eligible.filter(d=>d.kind==="NR"||d.kind==="Certificado");
  const cert=credentials.map(d=>({name:txt(d.name)||"Sem nome",kind:txt(d.kind),expiresAt:financeDay(d.expiresAt)?d.expiresAt:null,state:expiryState(d,today,end)}));
  const start=minute(e.workdayStart),finish=minute(e.workdayEnd),capacity=start!==null&&finish!==null&&finish>start?finish-start:null;
  const jobs=byTech.get(id)??[],slots=jobs.flatMap(o=>{const s=interval(o);return s?[s]:[];}).sort((a,b)=>a.start-b.start||a.end-b.end);
  let occupied=0,overlaps=0,last=-1;
  for(const s of slots){if(s.start<last)overlaps++;if(capacity!==null&&start!==null&&finish!==null){const lo=Math.max(s.start,start,last),hi=Math.min(s.end,finish);occupied+=Math.max(0,hi-lo);}last=Math.max(last,s.end);}
  const outside=capacity===null?null:slots.filter(s=>s.start<start!||s.end>finish!).length;
  const running=validOrders.some(o=>o.status==="Em andamento"&&technicianRef(o)===id);
  const uncertain=jobs.length-slots.length;
  return {id,name:txt(e.name)||id,skills:validServiceCompetencies(e.serviceCompetencies)?e.serviceCompetencies:[],certificates:cert.slice(0,30),certificatesTotal:cert.length,certificatesReview:cert.filter(c=>c.state!=="recorded").length,documentsExcluded:docs.length-eligible.length,capacityMinutes:capacity,occupiedMinutes:capacity===null?null:occupied,unallocatedMinutes:capacity===null?null:capacity-occupied,scheduled:jobs.length,uncertain,overlaps,outside,running,review:capacity===null||uncertain>0||overlaps>0||outside!==0||running};
 }).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id));
 return {today,day,employees:rows.length,excludedEmployees:staff.length-employees.length,excludedOrders:orders.length-validOrders.length,unknownAssignments,certificateReview:rows.filter(r=>r.certificatesReview>0||r.certificatesTotal===0||r.documentsExcluded>0).length,capacityReview:rows.filter(r=>r.review).length,rows:rows.slice(0,200),persisted:false as const,availabilityConfirmed:false as const};
}
export function routeSequence(staff:readonly Row[],orders:readonly Row[],employeeId:string,day:string){
 if(!ref(employeeId)||!financeDay(day)||staff.length>10000||orders.length>10000)throw Error("Referências inválidas.");
 const e=uniqueRows(staff).find(r=>r.id===employeeId&&r.status==="Ativo");if(!e)throw Error("Técnico ativo não confirmado.");
 const valid=uniqueRows(orders),jobs=valid.filter(o=>o.date===day&&o.status==="Agendada"&&technicianRef(o)===employeeId);
 const routeAddresses=new Map(jobs.map(o=>[o.id as string,plausibleRouteAddress(o.address)]));
 const rows=jobs.map(o=>{const slot=interval(o);return {id:o.id as string,start:slot?.start??null,end:slot?.end??null,addressPresent:!!routeAddresses.get(o.id as string),priority:txt(o.priority)};}).sort((a,b)=>(a.start??1441)-(b.start??1441)||a.id.localeCompare(b.id));
 let overlap=0,last=-1;for(const r of rows){if(r.start!==null&&r.end!==null){if(r.start<last)overlap++;last=Math.max(last,r.end);}}
 const unknownTime=rows.filter(r=>r.start===null).length,missingAddress=rows.filter(r=>!r.addressPresent).length;
 const keys=new Map(jobs.map(o=>[o.id as string,locationKey(o)]));
 const travel=routeTravel(rows.map(r=>({id:r.id,start:r.start,end:r.end,key:keys.get(r.id)??null})),learnedLocations(valid));
 const from=minute(e.workdayStart),to=minute(e.workdayEnd);
 const outsideShift=from!==null&&to!==null&&from<to?rows.filter(r=>r.start!==null&&r.end!==null&&(r.start<from||r.end>to)).length:null;
 const conflicts=overlap>0||travel.tightLegs>0||(outsideShift??0)>0;
 const routeState=rows.length===0?"empty":conflicts?"conflict":unknownTime||missingAddress||travel.unmeasuredLegs||outsideShift===null?"review":"estimated";
 let navigationUrl:string|null=null;
 if(rows.length>=1&&rows.length<=5&&!conflicts&&!unknownTime&&!missingAddress){
  const addresses=rows.map(r=>routeAddresses.get(r.id)!);
  const params=new URLSearchParams({api:"1",destination:addresses[addresses.length-1],travelmode:"driving"});
  if(addresses.length>1)params.set("origin",addresses[0]);
  if(addresses.length>2)params.set("waypoints",addresses.slice(1,-1).join("|"));
  const url="https://www.google.com/maps/dir/?"+params.toString();
  if(url.length<=2048)navigationUrl=url;
 }
 return {employeeId,day,navigationUrl,travel,routeState,outsideShift,total:rows.length,unknownTime,missingAddress,overlap,excluded:orders.length-valid.length,rows:rows.slice(0,200),routeOptimized:false as const,persisted:false as const};
}
