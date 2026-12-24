import {agendaDates,validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
export type AgendaTvPeriod="Dia"|"Semana";
const normalize=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
export function agendaTvTechnician(value:string){
 const clean=(value||"").trim();
 return !clean||/^(a definir|nao definid[oa]|nao informad[oa]|sem tecnico|tecnico a definir|-)$/.test(normalize(clean))?"":clean;
}
export function agendaTvIsCompleted(status:string){return /conclu|finaliz|encerrad|faturad/i.test(status||"");}
export function agendaTvGroups<T extends AgendaOrder>(orders:T[],today:string,period:AgendaTvPeriod,companyId:string){
 const days=new Set(agendaDates(today,period));
 const visible=orders.filter(order=>(!order.companyId||order.companyId===companyId)&&validAgendaDate(order.date)&&days.has(order.date)&&!/cancelad/i.test(order.status||""));
 const sorted=[...visible].sort((a,b)=>a.date.localeCompare(b.date)||(/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)?a.time:"99:99").localeCompare(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)?b.time:"99:99")||a.id.localeCompare(b.id));
 const groups=new Map<string,{name:string;list:T[]}>();
 for(const order of sorted){
   const name=agendaTvTechnician(order.tech),key=normalize(name);
   const group=groups.get(key)??{name,list:[]};group.list.push(order);groups.set(key,group);
 }
 return {orders:sorted,groups:[...groups.values()].sort((a,b)=>!a.name?1:!b.name?-1:a.name.localeCompare(b.name,"pt-BR"))};
}
export function agendaTvService(order:Pick<AgendaOrder,"service"|"serviceType">){
 // On a shared wall display, use the service category, not free-form notes that may contain addresses, phone numbers or private details.
 const service=normalize([order.serviceType,order.service].filter(Boolean).join(" "));
 if(/higieniza|limpeza/.test(service))return "Higienização";
 if(/instal|infraestrutura/.test(service))return "Instalação / infraestrutura";
 if(/preventiva|pmoc/.test(service))return "Manutenção preventiva";
 if(/corretiva|conserto|defeito|vazamento|nao gela/.test(service))return "Manutenção corretiva";
 return "Atendimento técnico";
}
export function agendaTvFreshness(status:"synced"|"syncing"|"offline"|"pending",lastSync:string,now:number){
 const stamp=Date.parse(lastSync);
 const label=Number.isFinite(stamp)?new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}).format(stamp):"não confirmada";
 if(status!=="synced"||!Number.isFinite(stamp)||!Number.isFinite(now)||now-stamp>120_000||stamp>now+60_000)return {stale:true,label,status:status==="offline"?"Sem conexão — dados locais":status==="syncing"?"Sincronizando — aguarde":"Atualização não confirmada"};
 return {stale:false,label,status:"Dados sincronizados"};
}
