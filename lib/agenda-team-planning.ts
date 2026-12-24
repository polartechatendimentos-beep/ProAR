import {validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
import {technicianCompetencyCandidates,type FieldTechnician} from "./field-service-competencies.ts";

type Customer=Record<string,unknown>;
type Input={companyId:string;staff:FieldTechnician[];orders:AgendaOrder[];customers:Customer[];target:AgendaOrder;date:string;time:string;durationMinutes:number};
const norm=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFC").toLocaleLowerCase("pt-BR").replace(/\s+/g," "):"";
const id=(v:unknown)=>typeof v==="string"?v.trim():"";
const time=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const mins=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3,5));
const closed=(o:AgendaOrder)=>/cancelad|conclu[ií]d|finalizad|encerrad|faturad/i.test(o.status);
const missing=(s:string)=>!s||/^(a definir|n[aã]o definid[oa]|n[aã]o informad[oa]|sem t[eé]cnico|t[eé]cnico a definir|-)$/.test(s);
function region(o:AgendaOrder,customers:Customer[]){
 if(!id(o.customerId)||!norm(o.address))return null;
 const linked=customers.filter(c=>id(c.id)===id(o.customerId));
 if(linked.length!==1||norm(linked[0].address)!==norm(o.address))return null;
 const city=id(linked[0].city),state=id(linked[0].state).toUpperCase();
 return city&&/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(state)?{key:norm(city)+"|"+state,label:city+" / "+state}:null;
}
export function planTeamAssignment(input:Input){
 const {staff,orders,customers,target,date,durationMinutes}=input;
 const qualification=technicianCompetencyCandidates(staff,target.serviceType);
 if(!input.companyId||target.companyId&&target.companyId!==input.companyId||orders.some(o=>o.companyId&&o.companyId!==input.companyId)||!validAgendaDate(date)||!time(input.time)||!Number.isInteger(durationMinutes)||durationMinutes<15||durationMinutes>480||mins(input.time)+durationMinutes>1440)return {valid:false,candidates:[],qualification,region:null,unassigned:0};
 const start=mins(input.time),end=start+durationMinutes,area=region(target,customers);
 const active=orders.filter(o=>o.id!==target.id&&!closed(o)&&(o.date===date||!validAgendaDate(o.date)));
 const orderCounts=new Map<string,number>();for(const o of orders)orderCounts.set(o.id,(orderCounts.get(o.id)||0)+1);
 if(!target.id||orderCounts.get(target.id)!==1)return {valid:false,candidates:[],qualification,region:area?.label??null,unassigned:0};
 const unassigned=active.filter(o=>!id(o.employeeId)&&!id(o.techId)&&missing(norm(o.tech))).length;
 const candidates=qualification.eligible.flatMap(name=>{
  const s=staff.find(v=>norm(v.name)===norm(name))!;
  let conflict=false,uncertain=false,load=0,count=0,previous:{o:AgendaOrder;end:number}|null=null,next:{o:AgendaOrder;start:number}|null=null;
  for(const o of active){
   const a=id(o.employeeId),b=id(o.techId),named=norm(o.tech)===norm(name);
   // A discrepant recorded identity is not silently treated as availability.
   if(a!==s.id&&b!==s.id&&!named)continue;
   if((a&&b&&a!==b)||(named&&(a||b)&&(a||b)!==s.id)||(!named&&!missing(norm(o.tech)))){uncertain=true;continue;}
   count++;
   const duration=o.estimatedDurationMinutes??o.durationMinutes;
   if(!o.id||orderCounts.get(o.id)!==1||!validAgendaDate(o.date)||!time(o.time)||typeof duration!=="number"||!Number.isInteger(duration)||duration<=0||mins(o.time)+duration>1440){uncertain=true;continue;}
   const from=mins(o.time),to=from+duration;load+=duration;
   if(start<to&&from<end)conflict=true;
   if(to<=start&&(!previous||to>previous.end))previous={o,end:to};
   if(from>=end&&(!next||from<next.start))next={o,start:from};
  }
  const prevRegion=previous?region(previous.o,customers):null,nextRegion=next?region(next.o,customers):null;
  const adjacent=[prevRegion,nextRegion].filter(Boolean),sameArea=area?adjacent.filter(r=>r?.key===area.key).length:0;
  return [{id:s.id,name,conflict,uncertain,load,count,sameArea,previous:previous?{id:previous.o.id,gapMinutes:start-previous.end,region:prevRegion?.label??null}:null,next:next?{id:next.o.id,gapMinutes:next.start-end,region:nextRegion?.label??null}:null}];
 }).sort((a,b)=>Number(a.conflict||a.uncertain)-Number(b.conflict||b.uncertain)||b.sameArea-a.sameArea||a.load-b.load||a.count-b.count||a.name.localeCompare(b.name,"pt-BR"));
 return {valid:true,candidates,qualification,region:area?.label??null,unassigned};
}
