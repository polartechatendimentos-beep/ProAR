import {validAgendaDate,type AgendaOrder} from "./agenda-calendar.ts";
type TimedOrder=Pick<AgendaOrder,"id"|"date"|"status"|"estimatedDurationMinutes"|"durationMinutes"|"checkInAt"|"checkOutAt">;
const explicitTimestamp=(v:unknown)=>{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v)||!validAgendaDate(v.slice(0,10)))return NaN;
 return Date.parse(v);
};
export function recordedVisitMinutes(order:TimedOrder,now:number){
 const a=explicitTimestamp(order.checkInAt),b=explicitTimestamp(order.checkOutAt);
 if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(now)||b<=a||b>now||b-a>24*3600000)return null;
 return (b-a)/60000;
}
export function visitTimingSummary(orders:TimedOrder[],start:string,end:string,now=Date.now()){
 if(!validAgendaDate(start)||!validAgendaDate(end)||end<start||!Number.isFinite(now))throw Error("Período inválido.");
 const variants=new Map<string,Set<string>>();
 for(const o of orders){if(!o.id)continue;const values=variants.get(o.id)??new Set<string>();values.add(JSON.stringify([o.date,o.status,o.estimatedDurationMinutes,o.durationMinutes,o.checkInAt,o.checkOutAt]));variants.set(o.id,values);}
 const ambiguousIds=new Set([...variants].filter(([,values])=>values.size>1).map(([id])=>id));
 const seen=new Set<string>();let completed=0,measured=0,minutes=0,paired=0,pairedReal=0,pairedEstimate=0,overEstimate=0;
 for(const o of orders){
  if(!o.id||ambiguousIds.has(o.id)||seen.has(o.id)||!validAgendaDate(o.date)||o.date<start||o.date>end||/cancelad/i.test(o.status)||!/conclu[ií]d|finalizad/i.test(o.status))continue;
  seen.add(o.id);completed++;
  const actual=recordedVisitMinutes(o,now);if(actual===null)continue;
  measured++;minutes+=actual;
  const estimate=o.estimatedDurationMinutes??o.durationMinutes??0;
  if(Number.isInteger(estimate)&&estimate>0&&estimate<=1440){paired++;pairedReal+=actual;pairedEstimate+=estimate;if(actual>estimate)overEstimate++;}
 }
 return {completed,measured,ambiguous:ambiguousIds.size,missing:completed-measured,recordedMinutes:Math.round(minutes),averageMinutes:measured?Math.round(minutes/measured):null,paired,pairedRealMinutes:Math.round(pairedReal),pairedEstimatedMinutes:pairedEstimate,overEstimate};
}
