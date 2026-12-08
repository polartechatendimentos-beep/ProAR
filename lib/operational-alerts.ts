/** Alerts reflect the existing, authorized views. No channel writes or customer sends. */
export type InboxSignal = {key:string; target:string; value:number};
export type AlertCursor = {watermark:number; keys:string[]};

export function observeInbox(signals:readonly InboxSignal[], cursor:AlertCursor|undefined, since=0) {
  const valid=signals.filter(row=>Number.isFinite(row.value)&&row.value>0);
  const watermark=Math.max(since,cursor?.watermark??0,...valid.map(row=>row.value));
  const atBoundary=new Set(cursor?.watermark===watermark?cursor.keys:[]);
  const seen=new Set(atBoundary);
  const added:InboxSignal[]=[];
  for(const row of valid) {
    if(cursor && row.value>=cursor.watermark && row.value>=since && !seen.has(row.key) &&
      (row.value>cursor.watermark || !cursor.keys.includes(row.key))) added.push(row);
    seen.add(row.key);
    if(row.value===watermark) atBoundary.add(row.key);
  }
  return {cursor:{watermark,keys:[...atBoundary]},added};
}

const offsetFormatter=new Intl.DateTimeFormat("en",{timeZone:"America/Sao_Paulo",timeZoneName:"longOffset"});
const visitLabel=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
type Visit={id:string;client:string;service:string;date:string;time:string;status:string;appointmentReminderHours?:number};
export function dueVisitAlerts(orders:readonly Visit[],now:number) {
  return orders.flatMap(order=>{
    if(!/^(agendad[oa]|reagendad[oa]|cliente confirmado|técnico a caminho)$/i.test(String(order.status??"").trim()))return [];
    if(!/^\d{4}-\d{2}-\d{2}$/.test(order.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(order.time))return [];
    const civil=order.date+"T"+order.time;
    const utc=new Date(civil+":00Z");
    if(!Number.isFinite(utc.getTime())||utc.toISOString().slice(0,16)!==civil)return [];
    const offset=offsetFormatter.formatToParts(utc).find(part=>part.type==="timeZoneName")?.value.replace("GMT","")||"+00:00";
    const start=Date.parse(civil+":00"+offset);
    const configured=order.appointmentReminderHours??24;
    const hours=[2,24,48].includes(configured)?configured:24;
    if(!Number.isFinite(start)||!Number.isFinite(now)||now>start||start-now>hours*3_600_000)return [];
    return [{key:order.id+":"+civil,id:order.id,start,title:order.client||"Visita agendada",detail:[order.service,visitLabel.format(start)].filter(Boolean).join(" • ")}];
  }).sort((a,b)=>a.start-b.start);
}
