import {validAgendaDate,shiftAgendaDate} from "./agenda-calendar.ts";
import type {CommercialRow} from "./commercial-insights.ts";
type Outcome={id:string;state:"converted"|"closed"|"open"|"review"|"draft"};
const norm=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase():"";
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12?Math.round(v*100):null;
const sellerOf=(s:unknown)=>typeof s==="string"&&s.trim()?s.trim():"Não informado";
const unique=<T extends {id:string}>(rows:T[])=>{const counts=new Map<string,number>();for(const r of rows){if(typeof r.id==="string"&&r.id.trim()&&r.id===r.id.trim())counts.set(r.id,(counts.get(r.id)??0)+1);}return rows.filter(r=>counts.get(r.id)===1);};
const confirmed=new Set(["pedido confirmado","venda confirmada","faturado","concluido"]);
function monthEnd(day:string){const d=new Date(day.slice(0,7)+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);return d.toISOString().slice(0,10);}
export function commercialPlanning(quotes:CommercialRow[],sales:CommercialRow[],outcomes:Outcome[],today:string,manualRate:number|null=null){
 if(!validAgendaDate(today)||manualRate!==null&&(!Number.isFinite(manualRate)||manualRate<0||manualRate>100))throw Error("Parâmetros inválidos.");
 const month=today.slice(0,7),end=monthEnd(today),older=shiftAgendaDate(today,-365),mature=shiftAgendaDate(today,-90);
 const outcome=new Map(outcomes.map(r=>[r.id,r.state])),q=unique(quotes),s=unique(sales);
 const cohort={won:0,closed:0,unresolved:0,review:0};
 const groups=new Map<string,{seller:string;actual:number;pipeline:number;orders:number;unpriced:number}>();
 const group=(name:string)=>{let g=groups.get(name);if(!g){g={seller:name,actual:0,pipeline:0,orders:0,unpriced:0};groups.set(name,g);}return g;};
 let pipeline=0,pipelineCount=0,pipelineExcluded=0,actual=0,saleCount=0,saleExcluded=sales.length-s.length;
 for(const row of q){
  const state=outcome.get(row.id);
  if(validAgendaDate(row.date??"")&&row.date!>=older&&row.date!<=mature){
   if(state==="converted")cohort.won++;else if(state==="closed")cohort.closed++;else if(state==="open")cohort.unresolved++;else if(state==="review")cohort.review++;
  }
  if(state!=="open")continue;
  const price=cents(row.value),due=row.endDate??"";
  // Expiration is a planning filter, not a promised closing date.
  if(price===null||!validAgendaDate(due)||due<today||due>end||!validAgendaDate(row.date??"")||row.date!>today||row.approvalRequired&&row.approvalStatus!=="Aprovado"){pipelineExcluded++;continue;}
  pipeline+=price;pipelineCount++;group(sellerOf(row.seller)).pipeline+=price;
 }
 for(const row of s){
  if(!confirmed.has(norm(row.status)))continue;
  // Converted budgets copy the original quote's date, not a verified sale date.
  if(row.sourceBudgetId||!validAgendaDate(row.date??"")||row.date!>today){saleExcluded++;continue;}
  if(!row.date!.startsWith(month+"-"))continue;
  const g=group(sellerOf(row.seller)),price=cents(row.value);
  if(price===null){saleExcluded++;g.unpriced++;continue;}
  actual+=price;saleCount++;g.actual+=price;g.orders++;
 }
 const resolved=cohort.won+cohort.closed,cohortTotal=resolved+cohort.unresolved+cohort.review;
 const observedRate=resolved>=20&&cohortTotal&&resolved/cohortTotal>=.8?cohort.won/resolved*100:null;
 const rate=manualRate??observedRate,expected=rate===null?null:Math.round(pipeline*rate/100);
 return {month,end,older,mature,cohort,observedRate,rate,rateSource:manualRate!==null?"manual":observedRate!==null?"histórico":"indisponível",pipeline,pipelineCount,pipelineExcluded,actual,saleCount,saleExcluded,expected,scenario:expected===null?null:actual+expected,sellers:[...groups.values()].sort((a,b)=>a.seller.localeCompare(b.seller,"pt-BR"))};
}
export function goalComparison(actual:number,targetReais:number|null,scenario:number|null){
 if(targetReais===null||!Number.isFinite(targetReais)||targetReais<=0||targetReais>1e12)return null;
 const target=Math.round(targetReais*100);if(target<=0)return null;
 return {target,attainment:actual/target*100,remaining:Math.max(0,target-actual),scenarioRemaining:scenario===null?null:Math.max(0,target-scenario)};
}
