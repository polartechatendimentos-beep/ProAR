import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {acquisitionSource,unknownAcquisitionSource,crmAcquisitionSources,type CrmAcquisitionSource} from "./crm-acquisition-source.ts";
import {acquisitionCostReport,ACQUISITION_COST_MODULE} from "./crm-acquisition-cost.ts";
import {financeCents} from "./automation-finance-overview.ts";
import {paymentProof,ownerLedgerIndex} from "./mobile-owner-summary.ts";
import type {ActionState,ActionRow as Row} from "./chatdesk-actions.ts";

const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-z0-9][a-z0-9-]{0,95}$/i.test(v);
const hash=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase();
const cancelled=(r:Row)=>/^(cancelad|estornad|anulad|excluid)/.test(norm(r.status));
const validRows=(v:unknown):v is Row[]=>Array.isArray(v)&&v.every(r=>r&&typeof r==="object"&&!Array.isArray(r));
const group=(source:CrmAcquisitionSource)=>({source,receivedCents:null as number|null,receiptEvents:0,verifiedConversions:0,review:0,costCents:null as number|null,costStatus:"Não informado"});
const validValue=(v:unknown)=>typeof v==="number"&&v>0?financeCents(v):null;
const count=(rows:Row[],field:string,value:unknown)=>rows.filter(r=>r[field]===value).length;
const completeOrder=(r:Row)=>["concluida","finalizada","faturada","encerrada"].includes(norm(r.status));
const completeSale=(r:Row)=>["pedido confirmado","faturada","faturado","entregue","concluida","concluido"].includes(norm(r.status));

/** Monthly cash movements, not quoted value, revenue recognition, or attribution of ad clicks.
 * A conversion is accepted as a whole only with unique source, customer, title and ledger proof.
 * No CAC/ROI inference; available marketing costs are independent management records. */
export function crmReceiptAttribution(state:ActionState,now:Date){
 const today=agendaToday(now),month=today.slice(0,7),modules=state.moduleRecords;
 const quotes=modules?.Orçamentos,sales=modules?.Vendas,finance=modules?.Financeiro,ledger=modules?.["Razão financeiro"],costs=modules?.[ACQUISITION_COST_MODULE];
 const available=validAgendaDate(today)&&[quotes,sales,finance,ledger,state.customers,state.serviceOrders].every(validRows);
 const result={month,available,complete:false,review:0,unattributedReceiptReview:0,rows:[] as ReturnType<typeof group>[]};
 if(!available)return result;
 const groups=new Map<CrmAcquisitionSource,ReturnType<typeof group>>();
 for(const src of [...crmAcquisitionSources,unknownAcquisitionSource])groups.set(src,group(src));
 if(validRows(costs))for(const cost of acquisitionCostReport(costs,month)){const g=groups.get(cost.source)!;g.costCents=cost.amountCents;g.costStatus=cost.status;}
 const ledgerIndex=ownerLedgerIndex(ledger),financeIds=new Set<string>(),processed=new Set<string>();
 for(const q of quotes){
  if(q.crmLeadKey===undefined&&q.crmContactKey===undefined&&q.crmSourceEventId===undefined)continue;
  const os=state.serviceOrders.filter(r=>r.sourceBudgetId===q.id),vs=sales.filter(r=>r.sourceBudgetId===q.id);
  if(!os.length&&!vs.length)continue;
  let source=acquisitionSource(q.crmAcquisitionSource),g=groups.get(source)!;
  const mark=()=>{g.review++;result.review++;};
  if(!validId(q.id)||count(quotes,"id",q.id)!==1||!validId(q.customerId)||count(state.customers,"id",q.customerId)!==1||!hash(q.crmLeadKey)||!hash(q.crmContactKey)||count(quotes,"crmLeadKey",q.crmLeadKey)!==1||typeof q.crmSourceEventId!=="string"||!q.crmSourceEventId.trim()||os.length+vs.length!==1){mark();continue;}
  const isOs=os.length===1,r=(isOs?os:vs)[0],field=isOs?"serviceOrderId":"saleId",opposite=isOs?"saleId":"serviceOrderId";
  if(!validId(r.id)||count(isOs?state.serviceOrders:sales,"id",r.id)!==1||r.customerId!==q.customerId){mark();continue;}
  if(source!==unknownAcquisitionSource&&r.crmAcquisitionSource!==source){source=unknownAcquisitionSource;g=groups.get(source)!;mark();continue;}
  const linked=finance.filter(t=>t[field]===r.id);
  const key=field+":"+r.id;processed.add(key);
  if(!linked.length){if(cancelled(r)||(isOs?completeOrder(r):completeSale(r)))mark();continue;}
  for(const t of linked)if(validId(t.id))financeIds.add(t.id);
  const amount=isOs?validValue(r.total):validValue(r.value);
  const groupsByType=new Map<string,Row[]>();
  for(const t of linked){const type=isOs?"os":String(t.sourceType??"");groupsByType.set(type,[...(groupsByType.get(type)||[]),t]);}
  const partitions=[...groupsByType.entries()];
  const scheduleOk=partitions.every(([type,items])=>(isOs||["PDV a prazo","PDV à vista"].includes(type)||partitions.length===1)&&
   (items.length===1?Number(items[0].installmentNumber??1)===1&&Number(items[0].installmentCount??1)===1:items.every(t=>Number.isInteger(t.installmentNumber)&&t.installmentCount===items.length&&Number(t.installmentNumber)>=1&&Number(t.installmentNumber)<=items.length)&&new Set(items.map(t=>t.installmentNumber)).size===items.length));
  if(!(cancelled(r)||(isOs?completeOrder(r):completeSale(r)))||r.noCharge===true||r.certameId||r.contractId||isOs&&(r.fieldBilling as Row|undefined)?.mode==="review"||amount===null||!scheduleOk||linked.some(t=>!validId(t.id)||count(finance,"id",t.id)!==1||t.customerId!==q.customerId||t.transactionType!=="Receber"||t[opposite]||t.purchaseId||t.empenhoId||t.contractId||norm(t.valueSyncSource).includes("catalogo")||validValue(t.value)===null)||linked.reduce((sum,t)=>sum+(validValue(t.value)??0),0)!==amount){mark();continue;}
  const proof=linked.map(t=>paymentProof(t,ledgerIndex,today));
  if(proof.some(p=>!p)||cancelled(r)&&proof.some(p=>p!.principal!==0)||!cancelled(r)&&linked.some(cancelled)){mark();continue;}
  g.verifiedConversions++;
  for(const p of proof){if(p!.events){g.receivedCents=(g.receivedCents??0)+p!.net;g.receiptEvents+=p!.events;}}
 }
 // Financial records that cannot be traced to a unique CRM origin must not
 // silently contribute to any channel; ordinary non-CRM receipts remain outside scope.
 for(const t of finance){
  if(t.transactionType!=="Receber"||financeIds.has(String(t.id)))continue;
  const linked=[...state.serviceOrders.filter(o=>o.id===t.serviceOrderId),...sales.filter(s=>s.id===t.saleId)];
  if(linked.some(r=>r.sourceBudgetId&&quotes.some(q=>q.id===r.sourceBudgetId&&(q.crmLeadKey!==undefined||q.crmContactKey!==undefined||q.crmSourceEventId!==undefined)))&&!processed.has((t.serviceOrderId?"serviceOrderId":"saleId")+":"+(t.serviceOrderId||t.saleId)))result.unattributedReceiptReview++;
 }
 result.complete=result.review===0&&result.unattributedReceiptReview===0;
 result.rows=[...groups.values()].filter(g=>g.verifiedConversions||g.review||g.costCents!==null||g.costStatus==="Conferir histórico");
 return result;
}
