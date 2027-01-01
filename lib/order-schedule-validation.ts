import {closedAgendaOrder,validAgendaDate} from "./agenda-calendar.ts";
import {absenceOn} from "./employee-absence.ts";
type Row=Record<string,unknown>;
const text=(value:unknown)=>String(value??"").trim();
const nameKey=(value:unknown)=>text(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ");
const placeholder=/^(a definir|nao definid[oa]|nao informad[oa]|sem tecnico|tecnico a definir|-)$/;
const active=(row:Row)=>!closedAgendaOrder({status:text(row.status)} as Parameters<typeof closedAgendaOrder>[0])&&!/^rascunho$/i.test(text(row.status));
const timePattern=/^([01]\d|2[0-3]):([0-5]\d)$/;
const legacyMinutes=120; // Same estimate used by the Agenda and the new-OS review.
const scheduleFields=["date","time","tech","employeeId","techId","estimatedDurationMinutes","durationMinutes"] as const;
const durationOf=(row:Row)=>text(row.estimatedDurationMinutes)||text(row.durationMinutes);

export class OrderScheduleConflict extends Error {
 readonly code="OS_SCHEDULE_CONFLICT";
 constructor(){super("Conflito de horário para o técnico selecionado. Escolha outro horário ou responsável.");}
}

export class OrderScheduleAvailability extends Error {
 readonly code="OS_SCHEDULE_UNAVAILABLE";
 constructor(message:string){super(message);}
}
const timeMinutes=(value:unknown)=>{const m=text(value).match(timePattern);return m?Number(m[1])*60+Number(m[2]):-1;};
/** A known employee's real registered work window and absence calendar, not a
 * guessed opening time. Manual legacy records with no window stay reviewable;
 * unattended proposals must never invent availability. */
export function employeeScheduleProblem(employee:Row|undefined,date:string,time:string,duration:number,requireKnown=false){
 if(!employee)return requireKnown?"Técnico ou expediente não confirmado. Confira o cadastro.":null;
 const name=text(employee.name||employee.employeeName)||"Técnico";
 const status=nameKey(employee.status);
 if(/inativ|desligad|afastad|ferias|bloquead/.test(status))return name+" não está disponível para agendamento.";
 if(absenceOn(employee,date))return name+" possui afastamento, folga ou ausência registrada nesta data.";
 const hasStart=Boolean(text(employee.workdayStart)),hasEnd=Boolean(text(employee.workdayEnd));
 if(!hasStart&&!hasEnd)return requireKnown?"Expediente não cadastrado para "+name+".":null;
 const from=timeMinutes(employee.workdayStart),to=timeMinutes(employee.workdayEnd),start=timeMinutes(time);
 if(from<0||to<=from)return "Corrija o expediente cadastrado de "+name+" antes de agendar.";
 if(start<from||start+duration>to)return "Atendimento fora do expediente de "+name+" ("+text(employee.workdayStart)+"–"+text(employee.workdayEnd)+").";
 return null;
}

/** Validate against the full authorized proposed state, immediately before its revision-checked save. */
export function assertOrderScheduleChanges(previous:Row[],incoming:Row[],staff:Row[]=[]){
 const aliases=new Map<string,Set<string>>();
 for(const employee of staff){
  const key=text(employee.id), name=nameKey(employee.name);
  if(key&&name&&!placeholder.test(name))aliases.set(key,new Set([...(aliases.get(key)||[]),name]));
 }
 const byId=new Map(previous.map(row=>[text(row.id),row]));
 const byDate=new Map<string,Array<{id:string;changed:boolean;ids:string[];names:Set<string>;from:number;to:number}>>();
 for(const row of incoming){
  if(!active(row))continue;
  const id=text(row.id),old=byId.get(id);
  const changed=!old||!active(old)||scheduleFields.some(field=>text(old[field])!==text(row[field]));
  const date=text(row.date),time=text(row.time),tech=nameKey(row.tech);
  const ids=[...new Set([text(row.employeeId),text(row.techId)].filter(Boolean))];
  const names=new Set(ids.flatMap(employee=>[...(aliases.get(employee)||[])]));
  if(tech&&!placeholder.test(tech))names.add(tech);
  // Partial schedules remain saveable and visible as backlog, not firm bookings.
  if(!date||!time||(!ids.length&&!names.size))continue;
  const match=time.match(timePattern);
  if(!match||!validAgendaDate(date)){
   if(changed)throw new Error("Informe uma data e um horário válidos para programar a OS.");
   continue;
  }
  const from=Number(match[1])*60+Number(match[2]), raw=durationOf(row), minutes=Number(raw);
  const validDuration=Number.isInteger(minutes)&&minutes>0&&minutes<=1440;
  if(changed&&raw&&!validDuration)throw new Error("Informe uma duração válida para programar a OS.");
  if(changed&&validDuration&&from+minutes>1440)throw new Error("A duração do atendimento precisa terminar no mesmo dia.");
  if(changed){
   const matched=ids.length?staff.filter(employee=>ids.includes(text(employee.id))):staff.filter(employee=>nameKey(employee.name||employee.employeeName)===tech);
   if(matched.length===1){
    const issue=employeeScheduleProblem(matched[0],date,time,validDuration?minutes:legacyMinutes);
    if(issue)throw new OrderScheduleAvailability(issue);
   }else if(matched.length>1&&matched.some(employee=>text(employee.workdayStart)||text(employee.workdayEnd)||absenceOn(employee,date)))throw new OrderScheduleAvailability("Existem cadastros de técnicos ambíguos. Selecione o responsável pelo ID para validar o expediente.");
  }

  const entries=byDate.get(date)||[];
  entries.push({id,changed,ids,names,from,to:Math.min(1440,from+(validDuration?minutes:legacyMinutes))});
  byDate.set(date,entries);
 }
 for(const entries of byDate.values()){
  if(!entries.some(entry=>entry.changed))continue;
  entries.sort((a,b)=>a.from-b.from);
  for(const [index,left] of entries.entries()){
   for(let i=index+1;i<entries.length&&entries[i].from<left.to;i++){
    const right=entries[i];
    if(left.id===right.id||(!left.changed&&!right.changed))continue;
    const sameTech=left.ids.length&&right.ids.length?left.ids.some(id=>right.ids.includes(id)):[...left.names].some(name=>right.names.has(name));
    if(sameTech)throw new OrderScheduleConflict();
   }
  }
 }
}

/** Snapshot-based suggestions only. The revision-checked server remains authoritative. */
export function exploreOrderSchedule<T extends Row>(orders:readonly T[], staff:readonly Row[], input:{date:string;time:string;tech:string;durationMinutes:number;creationRequestId?:string}) {
 const allocation = (value:unknown) => {
  const m=text(value).match(timePattern);
  return m ? Number(m[1])*60+Number(m[2]) : -1;
 };
 const empty={overlaps:[] as T[], nextTime:null as string|null};
 const minutes=input.durationMinutes||legacyMinutes, start=allocation(input.time), tech=nameKey(input.tech);
 if(!validAgendaDate(input.date)||start<0||!tech||placeholder.test(tech)||!Number.isInteger(minutes)||minutes<1||start+minutes>1440)return empty;
 const aliases=new Set(staff.filter(row=>nameKey(row.name)===tech).map(row=>text(row.id)).filter(Boolean));
 const intervals=orders.flatMap(order=>{
  if((input.creationRequestId&&order.creationRequestId===input.creationRequestId)||text(order.date)!==input.date||!active(order)||
     !(nameKey(order.tech)===tech||aliases.has(text(order.employeeId))||aliases.has(text(order.techId))))return [];
  const from=allocation(order.time);
  if(from<0)return [];
  const duration=Number(durationOf(order));
  const to=Math.min(1440,from+(Number.isInteger(duration)&&duration>0&&duration<=1440?duration:legacyMinutes));
  return [{order,from,to}];
 }).sort((a,b)=>a.from-b.from);
 const overlaps=intervals.filter(({from,to})=>start<to&&from<start+minutes).map(x=>x.order);
 if(!overlaps.length)return empty;
 // Don't recommend times outside the standard daytime search window; staff can still pick a custom time.
 const employee=staff.filter(row=>nameKey(row.name)===tech);
 const registeredEnd=employee.length===1?timeMinutes(employee[0].workdayEnd):-1;
 const dayEnd=registeredEnd>=0?registeredEnd:18*60;
 let slot=Math.ceil(start/15)*15;
 for(const {from,to} of intervals){
  if(to<=slot)continue;
  if(slot+minutes<=from)break;
  slot=Math.ceil(to/15)*15;
 }
 const nextTime=slot+minutes<=dayEnd ? [Math.floor(slot/60),slot%60].map(v=>String(v).padStart(2,"0")).join(":") : null;
 return {overlaps,nextTime:nextTime&&employee.length===1&&employeeScheduleProblem(employee[0],input.date,nextTime,minutes)?null:nextTime};
}
