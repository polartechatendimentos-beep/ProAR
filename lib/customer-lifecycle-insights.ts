import {agendaToday,validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
import type {CommercialRow} from "./commercial-insights.ts";
export type LifecycleCustomer={id:string;name:string;status:string};
export type LifecycleOrder=CommercialRow&{checkOutAt?:string};
const norm=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase():"";
const identifier=(v:unknown)=>typeof v==="string"&&v.trim()&&v===v.trim()?v:"";
const saleConfirmed=new Set(["pedido confirmado","venda confirmada","faturado","concluido"]);
const orderCompleted=new Set(["concluido","finalizado","concluida","finalizada"]);
const cancelled=(s:string)=>/^(cancelad|estornad|anulad|excluid|perdid|recusad|rejeitad|expirad)/.test(s);
const quoteOpen=new Set(["enviado","aguardando retorno","em negociacao","aprovado"]);
const countIds=(rows:{id:string}[])=>{const m=new Map<string,number>();for(const r of rows){const id=identifier(r.id);if(id)m.set(id,(m.get(id)??0)+1);}return m;};
function validDay(day:unknown,today:string):day is string{return typeof day==="string"&&validAgendaDate(day)&&day<=today;}
function checkoutDay(value:unknown,now:number){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return "";const t=Date.parse(value);return Number.isFinite(t)&&t<=now?agendaToday(new Date(t)):"";}
export function customerLifecycle(customers:LifecycleCustomer[],quotes:CommercialRow[],sales:CommercialRow[],orders:LifecycleOrder[],days:number,now:number){
 if(![90,180,365].includes(days)||!Number.isFinite(now))throw Error("Recorte inválido.");
 const today=agendaToday(new Date(now)),cutoff=shiftAgendaDate(today,-days),recent=shiftAgendaDate(today,-365);
 const ci=countIds(customers);
 type RecordView={id:string;name:string;status:string;last:string;lastSale:string;lastService:string;sales:number;services:number;pending:boolean;uncertain:boolean};
 const map=new Map<string,RecordView>();let excludedCustomers=0,unlinked=0;
 for(const c of customers){if(!identifier(c.id)||ci.get(c.id)!==1){excludedCustomers++;continue;}map.set(c.id,{id:c.id,name:c.name,status:norm(c.status),last:"",lastSale:"",lastService:"",sales:0,services:0,pending:false,uncertain:false});}
 const scan=(rows:CommercialRow[],kind:"quote"|"sale"|"order")=>{
  const ids=countIds(rows);
  for(const r of rows){
   const owner=map.get(identifier(r.customerId));
   if(!owner){unlinked++;continue;}
   if(!identifier(r.id)||ids.get(r.id)!==1){owner.uncertain=true;continue;}
   const status=norm(r.status);
   if(cancelled(status))continue;
   if(kind==="quote"){if(quoteOpen.has(status))owner.pending=true;else if(status!=="em elaboracao"&&!status.startsWith("convertid"))owner.uncertain=true;continue;}
   const confirmed=kind==="sale"?saleConfirmed.has(status):orderCompleted.has(status);
   if(!confirmed){owner.pending=true;continue;}
   const day=kind==="sale"?r.date:checkoutDay((r as LifecycleOrder).checkOutAt,now);
   if(!validDay(day,today)){owner.uncertain=true;continue;}
   if(day>owner.last)owner.last=day;
   if(kind==="sale"){if(day>owner.lastSale)owner.lastSale=day;if(day>=recent)owner.sales++;}
   else{if(day>owner.lastService)owner.lastService=day;if(day>=recent)owner.services++;}
  }
 };
 scan(quotes,"quote");scan(sales,"sale");scan(orders,"order");
 const active=[...map.values()].filter(c=>c.status==="ativo"),registeredInactive=[...map.values()].filter(c=>c.status==="inativo").length;
 const candidates=active.filter(c=>c.last&&c.last<=cutoff&&!c.pending&&!c.uncertain).sort((a,b)=>a.last.localeCompare(b.last)||a.name.localeCompare(b.name,"pt-BR"));
 const recurring=active.filter(c=>c.sales>=2||c.services>=2).sort((a,b)=>Math.max(b.sales,b.services)-Math.max(a.sales,a.services)||a.name.localeCompare(b.name,"pt-BR"));
 return {today,cutoff,active:active.length,registeredInactive,unknownStatus:map.size-active.length-registeredInactive,excludedCustomers,unlinked,missingHistory:active.filter(c=>!c.last).length,uncertain:active.filter(c=>c.uncertain).length,pending:active.filter(c=>c.pending).length,candidates,recurring};
}
