import {financeDay} from "./automation-finance-overview.ts";
import {FIELD_SERVICE_TYPES,validServiceCompetencies} from "./field-service-competencies.ts";
type Order={id?:unknown;status?:unknown;date?:unknown;time?:unknown;estimatedDurationMinutes?:unknown;employeeId?:unknown;techId?:unknown;serviceType?:unknown};
type Employee={id?:unknown;name?:unknown;status?:unknown;serviceCompetencies?:unknown;workdayStart?:unknown;workdayEnd?:unknown};
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const time=(v:unknown)=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
function slot(o:Order){
 const start=time(o.time),d=o.estimatedDurationMinutes;
 if(start===null||typeof d!=="number"||!Number.isInteger(d)||d<1||d>1440||start+d>1440)return null;
 return {start,end:start+d};
}
function counts<T extends {id?:unknown}>(rows:readonly T[]){const m=new Map<string,number>();for(const r of rows)if(r&&idOk(r.id))m.set(r.id,(m.get(r.id)??0)+1);return m;}
export function dispatchCandidates(orders:readonly Order[],employees:readonly Employee[],orderId:string,today:string){
 if(!idOk(orderId)||!financeDay(today)||orders.length>10000||employees.length>10000)throw Error("Fonte ou referência inválida.");
 const oc=counts(orders),ec=counts(employees),target=orders.find(o=>o?.id===orderId);
 if(!target||oc.get(orderId)!==1||target.status!=="Agendada")throw Error("Selecione uma OS agendada e única.");
 const service=FIELD_SERVICE_TYPES.find(s=>s===target.serviceType);
 const date=target.date,window=slot(target);
 if(!service||!financeDay(date)||date<today||!window)throw Error("Confirme tipo de serviço, data não passada, horário e duração prevista da OS.");
 const schedules=new Map<string,{booked:number;overlaps:number;uncertain:number}>();
 const get=(id:string)=>{let g=schedules.get(id);if(!g){g={booked:0,overlaps:0,uncertain:0};schedules.set(id,g);}return g;};
 let unresolved=0;
 for(const o of orders){
  if(!o||o.id===orderId||!["Agendada","Em andamento"].includes(String(o.status)))continue;
  const ongoing=o.status==="Em andamento",dated=financeDay(o.date);
  if(!ongoing&&dated&&o.date!==date)continue;
  const a=idOk(o.employeeId)?o.employeeId:null,b=idOk(o.techId)?o.techId:null,refs=[...new Set([a,b].filter((v):v is string=>v!==null))];
  if(!refs.length||refs.every(id=>ec.get(id)!==1))unresolved++;
  const s=slot(o);
  for(const id of refs){
   const g=get(id);g.booked++;
   if(ongoing||!dated||!idOk(o.id)||oc.get(o.id)!==1||a&&b&&a!==b||!s){g.uncertain++;continue;}
   if(s.start<window.end&&s.end>window.start)g.overlaps++;
  }
 }
 const rows=employees.filter(e=>e&&idOk(e.id)&&ec.get(e.id)===1).map(e=>{
  const id=e.id as string,g=schedules.get(id)??{booked:0,overlaps:0,uncertain:0},start=time(e.workdayStart),end=time(e.workdayEnd);
  const reasons:string[]=[];
  if(e.status!=="Ativo")reasons.push("inactive");
  if(!validServiceCompetencies(e.serviceCompetencies)||!e.serviceCompetencies.includes(service))reasons.push("skill");
  if(start===null||end===null||end<=start)reasons.push("workday_unknown");else if(window.start<start||window.end>end)reasons.push("outside_workday");
  if(g.overlaps)reasons.push("overlap");if(g.uncertain)reasons.push("schedule_review");
  return {id,name:typeof e.name==="string"&&e.name.trim()?e.name.trim().slice(0,200):id,...g,reasons,candidate:reasons.length===0};
 }).sort((a,b)=>Number(b.candidate)-Number(a.candidate)||a.booked-b.booked||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id));
 return {orderId,date,service,startMinute:window.start,endMinute:window.end,unresolvedOrders:unresolved,excludedEmployees:employees.length-rows.length,candidateCount:rows.filter(r=>r.candidate).length,employeeCount:rows.length,rows:rows.slice(0,200),persisted:false as const,availabilityConfirmed:false as const};
}
