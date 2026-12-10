import {validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
type SuggestionOrder=Pick<AgendaOrder,"id"|"date"|"time"|"tech"|"status"|"estimatedDurationMinutes"|"durationMinutes"|"employeeId"|"techId">;
type Input={technicians:string[];orders:SuggestionOrder[];date:string;time:string;durationMinutes:number;excludeOrderId?:string};
const key=(value:string)=>value.trim().normalize("NFC").toLocaleLowerCase("pt-BR").replace(/\s+/g," ");
const validTime=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value||"");
const missing=(value:string)=>!value||/^(não definido|nao definido|a definir|sem técnico|sem tecnico|técnico a definir|tecnico a definir|-|não informado|nao informado)$/i.test(value);
const minutes=(value:string)=>Number(value.slice(0,2))*60+Number(value.slice(3,5));
const duration=(o:SuggestionOrder)=>Number(o.estimatedDurationMinutes??o.durationMinutes??0);
const closed=(o:SuggestionOrder)=>/cancelad|conclu[ií]d|finalizad/i.test(o.status);
export function analyzeAgendaTechnicians(input:Input){
 if(!validAgendaDate(input.date)||!validTime(input.time)||!Number.isInteger(input.durationMinutes)||input.durationMinutes<1||minutes(input.time)+input.durationMinutes>1440)return {valid:false,ranked:[]};
 const names=new Map<string,string>();
 const aliases=new Map<string,Set<string>>(),idsByName=new Map<string,Set<string>>();
 for(const value of input.technicians){const n=key(value);if(!missing(n)&&!names.has(n))names.set(n,value.trim());}
 for(const o of input.orders){const n=key(o.tech||"");const id=o.employeeId||o.techId;if(id&&!missing(n)){const a=aliases.get(id)||new Set<string>();a.add(n);aliases.set(id,a);const b=idsByName.get(n)||new Set<string>();b.add(id);idsByName.set(n,b);}}
 const active=input.orders.filter(o=>o.id!==input.excludeOrderId&&!closed(o)&&(o.date===input.date||!validAgendaDate(o.date)));
 const start=minutes(input.time),end=start+input.durationMinutes;
 const ranked=[...names].map(([n,name])=>{
  let conflict=false,uncertain=(idsByName.get(n)?.size??0)>1,load=0,count=0;
  for(const o of active){
   const id=o.employeeId||o.techId,owner=key(o.tech||"");
   const linked=id?aliases.get(id):undefined;
   if(owner!==n&&!linked?.has(n))continue;
   count++;
   const d=duration(o);
   if(!validAgendaDate(o.date)||!validTime(o.time)||!Number.isInteger(d)||d<1||minutes(o.time)+d>1440){uncertain=true;continue;}
   const a=minutes(o.time),b=a+d;load+=d;
   if(start<b&&a<end)conflict=true;
  }
  return {name,minutes:load,count,conflict,uncertain};
 }).sort((a,b)=>Number(a.conflict||a.uncertain)-Number(b.conflict||b.uncertain)||a.minutes-b.minutes||a.count-b.count||a.name.localeCompare(b.name,"pt-BR"));
 return {valid:true,ranked};
}
export function suggestAgendaTechnician(input:Input){
 const {valid,ranked}=analyzeAgendaTechnicians(input);
 if(!valid)return null;
 const best=ranked.find(c=>!c.conflict&&!c.uncertain);
 if(!best)return null;
 const workload=Math.floor(best.minutes/60)+" h "+best.minutes%60+" min";
 return {name:best.name,reason:"Sem sobreposição nos registros completos consultados • "+workload+" estimados no dia"};
}
