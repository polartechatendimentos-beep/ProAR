import {agendaDates, validAgendaDate, type AgendaOrder} from "./agenda-calendar.ts";
import {orderEndTime} from "./order-workspace-state.ts";

export type AgendaTvMode = "Dia" | "Semana";
export function agendaTvMode(value: string | null): AgendaTvMode | null {
 return value === "dia" ? "Dia" : value === "semana" ? "Semana" : null;
}
export function agendaTvTime(order: AgendaOrder) {
 const start = String(order.time || "");
 if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) return "A definir";
 const end = orderEndTime(order);
 return end ? start + " – " + end : start;
}
export function agendaTvStatus(order: AgendaOrder) {
 const label = String(order.status || "").trim();
 if (/conclu|finaliz|faturad|encerrad/i.test(label)) return {label:"Concluída",tone:"done"};
 if (/em (andamento|atendimento|campo|execu)|executando|técnico no local/i.test(label)) return {label:"Em execução",tone:"active"};
 if (/aguardando|pendente/i.test(label)) return {label,tone:"pending"};
 if (/cancelad/i.test(label)) return {label,tone:"cancelled"};
 return {label:label || "Sem situação",tone:"scheduled"};
}
export function agendaTvWeekLabel(dates: string[]) {
 if(dates.length !== 7) return "";
 const start = new Date(dates[0]+"T12:00:00Z");
 const end = new Date(dates[6]+"T12:00:00Z");
 const sameMonth = dates[0].slice(0,7) === dates[6].slice(0,7);
 return start.toLocaleDateString("pt-BR",{day:"numeric",...(sameMonth?{}:{month:"long" as const}),...(dates[0].slice(0,4)===dates[6].slice(0,4)?{}:{year:"numeric" as const}),timeZone:"UTC"})+
  " a "+end.toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
}
export function agendaTvDays<T extends AgendaOrder>(orders:T[], anchor:string, mode:AgendaTvMode, companyId:string) {
 const byDate = new Map(agendaDates(anchor,mode).map(day=>[day,[] as T[]]));
 for(const order of orders) {
  if((order.companyId&&order.companyId!==companyId)||!validAgendaDate(order.date)||/rascunho|cancelad/i.test(order.status)) continue;
  byDate.get(order.date)?.push(order);
 }
 return [...byDate].map(([date,list])=>({date,orders:list.sort((a,b)=>{
  const key=(r:T)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(r.time||""))?r.time:"99:99";
  return key(a).localeCompare(key(b))||a.id.localeCompare(b.id);
 })}));
}
