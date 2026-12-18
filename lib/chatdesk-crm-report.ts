import {crmLossReason} from "./chatdesk-crm-loss.ts";
import type {ActionState,ActionRow} from "./chatdesk-actions";
import {crmLeadSources} from "./chatdesk-crm.ts";
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase():"";
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-z0-9][a-z0-9-]{0,95}$/i.test(v);
const hash=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const value=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12?Math.round(v*100):null;
const cancelled=(row:ActionRow)=>/^(cancelad|estornad|anulad|excluid)/.test(norm(row.status));
const index=(rows:ActionRow[],field:string)=>{
 const out=new Map<string,ActionRow[]>();
 for(const row of rows){if(!row||typeof row!=="object"||!validId(row[field]))continue;const k=row[field] as string;out.set(k,[...(out.get(k)||[]),row]);}
 return out;
};
export function crmConversionReport(state:ActionState){
 const quotes=state.moduleRecords["Orçamentos"]??[],sales=state.moduleRecords.Vendas??[];
 if(!Array.isArray(quotes)||!Array.isArray(sales)||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders))throw Error("Base comercial inconsistente.");
 const quoteIds=index(quotes,"id"),customers=index(state.customers,"id"),ordersByBudget=index(state.serviceOrders,"sourceBudgetId"),salesByBudget=index(sales,"sourceBudgetId"),orderIds=index(state.serviceOrders,"id"),saleIds=index(sales,"id");
 const candidates=quotes.filter(q=>q&&typeof q==="object"&&(q.crmLeadKey!==undefined||q.crmContactKey!==undefined||q.crmSourceEventId!==undefined));
 const leads=new Map<string,number>();for(const q of candidates){if(typeof q.crmLeadKey==="string")leads.set(q.crmLeadKey,(leads.get(q.crmLeadKey)||0)+1);}
 const result={crmQuotes:0,excluded:0,unpriced:0,converted:0,withOrder:0,withSale:0,withBoth:0,unlinkedConvertedStatus:0,ambiguousLinks:0,closedWithoutLink:0,openWithoutLink:0,quotedCents:0,convertedQuotedCents:0,byService:[] as {service:string;quotes:number;converted:number}[],bySource:[] as {source:string;quotes:number;converted:number}[]};
 const losses=new Map<string,number>();
 const sources=new Map<string,{source:string;quotes:number;converted:number}>();
 const groups=new Map<string,{service:string;quotes:number;converted:number}>();
 for(const q of candidates){
  if(!validId(q.id)||quoteIds.get(q.id)?.length!==1||!validId(q.customerId)||customers.get(q.customerId)?.length!==1||!hash(q.crmLeadKey)||!hash(q.crmContactKey)||typeof q.crmSourceEventId!=="string"||!q.crmSourceEventId.trim()||leads.get(String(q.crmLeadKey))!==1){result.excluded++;continue;}
  result.crmQuotes++;
  const amount=value(q.value);if(amount===null)result.unpriced++;else result.quotedCents+=amount;
  const os=ordersByBudget.get(q.id)||[],vs=salesByBudget.get(q.id)||[];
  const linked=(rows:ActionRow[],ids:Map<string,ActionRow[]>)=>rows.filter(r=>validId(r.id)&&ids.get(r.id)?.length===1&&r.customerId===q.customerId&&!cancelled(r)&&typeof r.status==="string"&&!!r.status.trim());
  const orders=linked(os,orderIds),validSales=linked(vs,saleIds);
  // Multiple active records or conflicting ownership require review, not a guessed conversion.
  const bad=(rows:ActionRow[],valid:ActionRow[])=>rows.some(r=>r.customerId!==q.customerId||!validId(r.id)||(!cancelled(r)&&!valid.includes(r)))||valid.length>1;
  const ambiguous=bad(os,orders)||bad(vs,validSales);
  const hasOrder=!ambiguous&&orders.length===1,hasSale=!ambiguous&&validSales.length===1,converted=hasOrder||hasSale;
  if(ambiguous)result.ambiguousLinks++;
  if(hasOrder)result.withOrder++;if(hasSale)result.withSale++;if(hasOrder&&hasSale)result.withBoth++;
  if(converted){result.converted++;if(amount!==null)result.convertedQuotedCents+=amount;}
  else if(/^convertid/.test(norm(q.status)))result.unlinkedConvertedStatus++;
  else if(/^(cancelad|recusad|rejeitad|expirad)/.test(norm(q.status)))result.closedWithoutLink++;
  else result.openWithoutLink++;
  if(!converted && !ambiguous && /^(recusad|rejeitad)/.test(norm(q.status))){
   const reason=crmLossReason(q.crmLossReason) ?? "Motivo não registrado";
   losses.set(reason,(losses.get(reason) ?? 0)+1);
  }
  const service=norm(q.crmService),label=({"instalacao":"Instalação","higienizacao":"Higienização","pmoc":"PMOC","remocao":"Remoção","avaliacao tecnica":"Avaliação técnica"} as Record<string,string>)[service]||"Outros / não classificados";
  const source=crmLeadSources.find(channel=>channel===q.crmSourceChannel)||"Origem não registrada";
  const channel=sources.get(source)||{source,quotes:0,converted:0};
  channel.quotes++;
  if(converted)channel.converted++;
  sources.set(source,channel);
  const g=groups.get(label)||{service:label,quotes:0,converted:0};g.quotes++;if(converted)g.converted++;groups.set(label,g);
 }
 result.byService=[...groups.values()].sort((a,b)=>b.quotes-a.quotes||a.service.localeCompare(b.service));
 result.bySource=[...sources.values()].sort((a,b)=>b.converted-a.converted||a.source.localeCompare(b.source,"pt-BR"));
 return {...result,byLossReason:[...losses].map(([reason,count])=>({reason,count})).sort((a,b)=>b.count-a.count||a.reason.localeCompare(b.reason,"pt-BR")),conversionRate:result.crmQuotes?result.converted/result.crmQuotes:null};
}
