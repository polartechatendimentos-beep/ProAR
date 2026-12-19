import {closedAgendaOrder,validAgendaDate} from "./agenda-calendar.ts";
import {FIELD_SERVICE_TYPES,validServiceCompetencies} from "./field-service-competencies.ts";
type Row=Record<string,unknown>;
const text=(value:unknown)=>String(value??"").trim();
const nameKey=(value:unknown)=>text(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ");
const placeholder=/^(a definir|nao definid[oa]|nao informad[oa]|sem tecnico|tecnico a definir|-)$/;
const active=(row:Row)=>!closedAgendaOrder({status:text(row.status)} as Parameters<typeof closedAgendaOrder>[0])&&!/^rascunho$/i.test(text(row.status));
const timePattern=/^([01]\d|2[0-3]):([0-5]\d)$/;
const legacyMinutes=120; // Same estimate used by the Agenda and the new-OS review.
const scheduleFields=["date","time","tech","employeeId","techId","estimatedDurationMinutes","durationMinutes","serviceType"] as const;
const hasScheduleChange=(before:Row|undefined,after:Row)=>!before||!active(before)||scheduleFields.some(field=>text(before[field])!==text(after[field]));
const minuteOf=(value:unknown)=>{
 const match=text(value).match(timePattern);
 return match?Number(match[1])*60+Number(match[2]):null;
};
const durationOf=(row:Row)=>text(row.estimatedDurationMinutes)||text(row.durationMinutes);

export class OrderAssignmentUnavailable extends Error {
 readonly code="OS_TECHNICIAN_UNAVAILABLE";
}
export class OrderScheduleConflict extends Error {
 readonly code="OS_SCHEDULE_CONFLICT";
 constructor(){super("Conflito de horário para o técnico selecionado. Escolha outro horário ou responsável.");}
}

/** Validate against the full authorized proposed state, immediately before its revision-checked save. */
export function assertOrderScheduleChanges(previous:Row[],incoming:Row[],staff:Row[]=[]){
 const aliases=new Map<string,Set<string>>(),staffById=new Map<string,Row[]>(),staffByName=new Map<string,Row[]>();
 for(const employee of staff){
  const key=text(employee.id), name=nameKey(employee.name);
  if(key)staffById.set(key,[...(staffById.get(key)||[]),employee]);
  if(name&&!placeholder.test(name))staffByName.set(name,[...(staffByName.get(name)||[]),employee]);
  if(key&&name&&!placeholder.test(name))aliases.set(key,new Set([...(aliases.get(key)||[]),name]));
 }
 const byId=new Map(previous.map(row=>[text(row.id),row]));
 const byDate=new Map<string,Array<{id:string;changed:boolean;ids:string[];names:Set<string>;from:number;to:number}>>();
 for(const row of incoming){
  if(!active(row))continue;
  const id=text(row.id),old=byId.get(id);
  const changed=hasScheduleChange(old,row);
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
   if(ids.length>1)throw new OrderAssignmentUnavailable("A OS tem vínculos diferentes para o responsável. Selecione o técnico novamente.");
   const profiles=ids.length?staffById.get(ids[0])||[]:staffByName.get(tech)||[];
   // Legacy text-only visits still participate in conflict detection. Do not guess
   // between homonyms, treat absence of profile data as competence, or alter old OS.
   if(ids.length&&profiles.length>1)throw new OrderAssignmentUnavailable("Cadastro duplicado para o técnico. Confira o responsável antes de salvar.");
   const employee=profiles.length===1?profiles[0]:undefined;
   if(employee){
    const status=nameKey(employee.status);
    if(status&&status!=="ativo")throw new OrderAssignmentUnavailable("O técnico não está ativo. Escolha outro responsável.");
    const journeyStart=minuteOf(employee.workdayStart),journeyEnd=minuteOf(employee.workdayEnd);
    if(text(employee.workdayStart)||text(employee.workdayEnd)){
     if(journeyStart===null||journeyEnd===null||journeyStart>=journeyEnd)throw new OrderAssignmentUnavailable("Confira a jornada cadastrada do técnico antes de salvar.");
     if(from<journeyStart||from+(validDuration?minutes:legacyMinutes)>journeyEnd)throw new OrderAssignmentUnavailable("O atendimento está fora da jornada cadastrada do técnico.");
    }
    const service=FIELD_SERVICE_TYPES.find(value=>nameKey(value)===nameKey(row.serviceType));
    if(service&&Array.isArray(employee.serviceCompetencies)&&employee.serviceCompetencies.length&&
      (!validServiceCompetencies(employee.serviceCompetencies)||!employee.serviceCompetencies.includes(service))){
      throw new OrderAssignmentUnavailable("O técnico não tem competência cadastrada para este serviço.");
    }
   }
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

/** Read-only diagnosis after a revision-checked write loses a race. Never merge or retry the write here. */
export function concurrentScheduleConflict(previous:Row[],attempted:Row[],latest:Row[],staff:Row[]){
 const before=new Map(previous.map(row=>[text(row.id),row])),current=new Map(latest.map(row=>[text(row.id),row]));
 const attempts=attempted.filter(row=>active(row)&&hasScheduleChange(before.get(text(row.id)),row));
 // A different intervening edit to the same OS still needs general version review.
 const replayable=attempts.filter(row=>{
  const id=text(row.id),old=before.get(id),now=current.get(id);
  return old?!!now&&!hasScheduleChange(old,now)&&active(now):!now;
 });
 if(!replayable.length)return null;
 const selected=new Map(replayable.map(row=>[text(row.id),row]));
 const candidate=[...latest.map(row=>selected.get(text(row.id))||row),...replayable.filter(row=>!current.has(text(row.id)))];
 try{assertOrderScheduleChanges(latest,candidate,staff);}
 catch(error){if(error instanceof OrderScheduleConflict||error instanceof OrderAssignmentUnavailable)return {code:error.code,error:error.message};}
 return null;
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
 const dayEnd=18*60;
 let slot=Math.ceil(start/15)*15;
 for(const {from,to} of intervals){
  if(to<=slot)continue;
  if(slot+minutes<=from)break;
  slot=Math.ceil(to/15)*15;
 }
 const nextTime=slot+minutes<=dayEnd ? [Math.floor(slot/60),slot%60].map(v=>String(v).padStart(2,"0")).join(":") : null;
 return {overlaps,nextTime};
}
