import {previewCompetenceResult,type ResultTitle} from "./automation-competence-result.ts";
import {financeDay} from "./automation-finance-overview.ts";
export type ComparisonMode="month"|"year";
function bounds(mode:ComparisonMode,period:string){
 const re=mode==="month"?/^(20\d{2})-(0[1-9]|1[0-2])$/:/^(20\d{2})$/;
 const match=re.exec(period);
 if(!match||Number(match[1])<2000)throw Error("Informe competência válida entre 2001 e 2099.");
 const year=Number(match[1]),month=mode==="month"?Number(match[2]):1;
 const start=new Date(Date.UTC(year,month-1,1)),end=new Date(Date.UTC(year,mode==="month"?month:12,0));
 return {year,month,from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)};
}
const monthKey=(year:number,month:number)=>new Date(Date.UTC(year,month-1,1)).toISOString().slice(0,7);
export function comparisonPeriods(mode:ComparisonMode,period:string){
 if(mode!=="month"&&mode!=="year")throw Error("Visão inválida.");
 const b=bounds(mode,period);
 if(b.year<2001)throw Error("Selecione competência de 2001 em diante.");
 const previous=mode==="month"?monthKey(b.year,b.month-1):String(b.year-1);
 const yearAgo=mode==="month"?monthKey(b.year-1,b.month):null;
 return {current:b,previous:bounds(mode,previous),yearAgo:yearAgo?bounds(mode,yearAgo):null};
}
type PeriodBounds=ReturnType<typeof bounds>;
function summarize(titles:readonly ResultTitle[],b:PeriodBounds,today:string){
 const r=previewCompetenceResult(titles,b.from,b.to);
 return {from:b.from,to:b.to,calendarDays:(Date.parse(b.to)-Date.parse(b.from))/86400000+1,closed:b.to<today,total:r.total,excluded:r.excluded,undated:r.undated,uncategorized:r.uncategorized,complete:r.complete,eligibleCount:r.total.receiveCount+r.total.payCount};
}
type PeriodResult=ReturnType<typeof summarize>;
function compare(current:PeriodResult,base:PeriodResult){
 const valid=current.complete&&base.complete&&current.eligibleCount>0&&base.eligibleCount>0;
 const delta=(a:number,b:number)=>({deltaCents:valid?a-b:null,percent:valid&&b>0?(a-b)/b*100:null});
 return {valid,receive:delta(current.total.receiveCents,base.total.receiveCents),pay:delta(current.total.payCents,base.total.payCents),netDeltaCents:valid?current.total.netCents-base.total.netCents:null};
}
export function financePeriodComparison(titles:readonly ResultTitle[],mode:ComparisonMode,period:string,today:string){
 if(!financeDay(today)||titles.length>10000)throw Error("Fonte inválida.");
 const b=comparisonPeriods(mode,period);
 if(b.current.from>today)throw Error("Selecione uma competência iniciada.");
 const current=summarize(titles,b.current,today),previous=summarize(titles,b.previous,today),yearAgo=b.yearAgo?summarize(titles,b.yearAgo,today):null;
 return {mode,period,today,current,previous,yearAgo,previousChange:compare(current,previous),yearAgoChange:yearAgo?compare(current,yearAgo):null,nominal:true as const,accountingDre:false as const,persisted:false as const};
}
