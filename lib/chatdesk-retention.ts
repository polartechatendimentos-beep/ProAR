import {agendaToday,shiftAgendaDate,validAgendaDate} from "./agenda-calendar.ts";
import type {ActionRow,ActionState} from "./chatdesk-actions.ts";

const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-z0-9][a-z0-9._-]{0,95}$/i.test(v);
const norm=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase():"";
const day=(v:unknown)=>typeof v==="string"&&validAgendaDate(v)?v:"";
const instantDay=(v:unknown)=>{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!day(v.slice(0,10)))return "";
 const stamp=new Date(v);
 return Number.isFinite(stamp.valueOf())?agendaToday(stamp):"";
};
const counts=(rows:readonly ActionRow[])=>{
 const index=new Map<string,number>();
 for(const r of rows)if(validId(r?.id))index.set(r.id,(index.get(r.id)||0)+1);
 return index;
};
export const retentionDays=[30,60,90] as const;
export type RetentionDays=typeof retentionDays[number];
export function retentionWindows(today:string,days:RetentionDays){
 if(!day(today)||!retentionDays.includes(days))throw Error("Janela inválida.");
 return {previous:{from:shiftAgendaDate(today,1-2*days),to:shiftAgendaDate(today,-days)},current:{from:shiftAgendaDate(today,1-days),to:today}};
}
type Window=ReturnType<typeof retentionWindows>;
type Span={start:string;end:string};
const within=(event:Span,range:{from:string;to:string})=>event.end>=range.from&&event.start<=range.to;

export function crmRetentionReport(state:ActionState,contracts:readonly ActionRow[]|null,windows:Window){
 const customers=counts(state.customers);
 const sales=Array.isArray(state.moduleRecords.Vendas)?state.moduleRecords.Vendas:[];
 function measure(rows:readonly ActionRow[],eligible:(row:ActionRow)=>boolean,event:(row:ActionRow)=>Span|null){
  const ids=counts(rows),prior=new Set<string>(),current=new Set<string>();
  let priorRecords=0,currentRecords=0,excluded=0;
  for(const row of rows){
   if(!row||!eligible(row))continue;
   const span=event(row);
   if(!span||!validId(row.id)||ids.get(row.id)!==1||!validId(row.customerId)||customers.get(row.customerId)!==1){excluded++;continue;}
   if(within(span,windows.previous)){prior.add(row.customerId);priorRecords++;}
   if(within(span,windows.current)){current.add(row.customerId);currentRecords++;}
  }
  const retained=[...prior].filter(id=>current.has(id)).length;
  return {priorCustomers:prior.size,currentCustomers:current.size,retained,retention:prior.size?retained/prior.size:null,priorRecords,currentRecords,excluded};
 }
 const one=(value:string)=>value?{start:value,end:value}:null;
 return {
  windows,
  orders:measure(state.serviceOrders,r=>/^(concluida|finalizada|encerrada|faturada|paga)$/.test(norm(r.status)),r=>one(instantDay(r.checkOutAt)||instantDay(r.completedAt)||day(r.completedAt))),
  sales:measure(sales,r=>norm(r.category)==="venda pdv"&&norm(r.status)==="pedido confirmado",r=>one(instantDay(r.createdAt)||day(r.date))),
  contracts:contracts===null?null:measure(contracts,r=>r.status==="active"||r.status==="closed",r=>{
   const start=day(r.startDate),end=day(r.endDate);
   return start&&end&&end>=start?{start,end}:null;
  }),
 };
}
