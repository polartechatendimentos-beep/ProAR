import {validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
type TimedOrder=Pick<AgendaOrder,"id"|"date"|"status"|"estimatedDurationMinutes"|"durationMinutes"|"checkInAt"|"checkOutAt">;
const explicitTimestamp=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;
export function recordedVisitMinutes(order:TimedOrder,now:number){
 const a=explicitTimestamp(order.checkInAt),b=explicitTimestamp(order.checkOutAt);
 if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(now)||b<=a||b>now||b-a>24*3600000)return null;
 return (b-a)/60000;
}
export function visitTimingSummary(orders:TimedOrder[],start:string,end:string,now=Date.now()){
 if(!validAgendaDate(start)||!validAgendaDate(end)||end<start)throw Error("Período inválido.");
 const seen=new Set<string>();let completed=0,measured=0,minutes=0,paired=0,pairedReal=0,pairedEstimate=0,overEstimate=0;
 for(const o of orders){
  if(!o.id||seen.has(o.id)||!validAgendaDate(o.date)||o.date<start||o.date>end||/cancelad/i.test(o.status)||!/conclu[ií]d|finalizad/i.test(o.status))continue;
  seen.add(o.id);completed++;
  const actual=recordedVisitMinutes(o,now);if(actual===null)continue;
  measured++;minutes+=actual;
  const estimate=Number(o.estimatedDurationMinutes??o.durationMinutes??0);
  if(Number.isInteger(estimate)&&estimate>0&&estimate<=1440){paired++;pairedReal+=actual;pairedEstimate+=estimate;if(actual>estimate)overEstimate++;}
 }
 return {completed,measured,missing:completed-measured,recordedMinutes:Math.round(minutes),averageMinutes:measured?Math.round(minutes/measured):null,paired,pairedRealMinutes:Math.round(pairedReal),pairedEstimatedMinutes:pairedEstimate,overEstimate};
}
