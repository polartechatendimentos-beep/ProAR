import {incidentRows,hasOpenIncident} from "./mobile-operational-review.ts";

/**
 * V80 — histórico centralizado de ocorrências e não conformidades de todas as OS,
 * inclusive concluídas e canceladas. Somente leitura: a resolução continua no fluxo
 * da OS (outro supervisor, justificativa). Históricos malformados aparecem como
 * "conferir", nunca como resolvidos.
 */
type Row=Record<string,unknown>;
export type IncidentHistoryRow={orderId:string;orderStatus:string;client:string;date:string|null;incidentId:string;description:string;status:"open"|"resolved";reportedBy:string;reportedAt:string;resolvedBy:string|null;resolvedAt:string|null;resolution:string|null;hoursToResolve:number|null;orderClosed:boolean};
export type IncidentHistoryFilter={status?:"open"|"resolved"|"all";from?:string;to?:string;query?:string};
const text=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
const day=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:null;
const closed=(v:unknown)=>/conclu[ií]d|finalizad|encerrad|cancelad|faturad/i.test(String(v??""));
const fold=(v:string)=>v.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();

export function incidentHistory(orders:readonly Row[],filter:IncidentHistoryFilter={},limit=500){
 const rows:IncidentHistoryRow[]=[],review:{orderId:string;orderStatus:string}[]=[];
 const query=fold(text(filter.query,120)),from=day(filter.from),to=day(filter.to);
 for(const order of orders){
  if(!order||typeof order!=="object"||typeof order.id!=="string"||order.fieldIncidents===undefined)continue;
  const raw=order.fieldIncidents,valid=incidentRows(raw);
  if(!Array.isArray(raw)||valid.length!==raw.length||new Set(valid.map(i=>i.id)).size!==valid.length){review.push({orderId:order.id,orderStatus:text(order.status,70)});continue;}
  for(const i of valid){
   const reported=Date.parse(i.reportedAt),resolved=typeof i.resolvedAt==="string"?Date.parse(i.resolvedAt):NaN;
   rows.push({orderId:order.id,orderStatus:text(order.status,70),client:text(order.client,150),date:day(order.date),incidentId:i.id,description:text(i.description,1000),status:i.status,reportedBy:text(i.reportedBy,120),reportedAt:i.reportedAt,
    resolvedBy:i.status==="resolved"?text(i.resolvedBy,120)||null:null,resolvedAt:i.status==="resolved"&&typeof i.resolvedAt==="string"?i.resolvedAt:null,resolution:i.status==="resolved"?text(i.resolution,1000)||null:null,
    hoursToResolve:i.status==="resolved"&&Number.isFinite(reported)&&Number.isFinite(resolved)&&resolved>=reported?Math.round((resolved-reported)/360000)/10:null,orderClosed:closed(order.status)});
  }
  if(hasOpenIncident(order)&&valid.every(i=>i.status==="resolved"))review.push({orderId:order.id,orderStatus:text(order.status,70)});
 }
 const filtered=rows.filter(r=>(filter.status==="open"?r.status==="open":filter.status==="resolved"?r.status==="resolved":true)
  &&(!from||r.reportedAt.slice(0,10)>=from)&&(!to||r.reportedAt.slice(0,10)<=to)
  &&(!query||fold([r.orderId,r.client,r.description,r.resolution??"",r.reportedBy].join(" ")).includes(query)));
 filtered.sort((a,b)=>(a.status===b.status?0:a.status==="open"?-1:1)||b.reportedAt.localeCompare(a.reportedAt)||a.orderId.localeCompare(b.orderId));
 const resolvedTimes=filtered.map(r=>r.hoursToResolve).filter((h):h is number=>h!==null).sort((a,b)=>a-b);
 const recurrent=new Map<string,number>();for(const r of filtered)if(r.client)recurrent.set(r.client,(recurrent.get(r.client)??0)+1);
 return {
  summary:{total:filtered.length,open:filtered.filter(r=>r.status==="open").length,resolved:filtered.filter(r=>r.status==="resolved").length,
   openOnClosedOrders:filtered.filter(r=>r.status==="open"&&r.orderClosed).length,
   medianHoursToResolve:resolvedTimes.length?resolvedTimes[Math.floor((resolvedTimes.length-1)/2)]:null,
   needsReview:review.length},
  recurrentClients:[...recurrent].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,10).map(([client,count])=>({client,count})),
  review:review.slice(0,50),rows:filtered.slice(0,limit),limit,persisted:false as const,
 };
}

export function incidentHistoryCsv(rows:readonly IncidentHistoryRow[]){
 const cell=(v:unknown)=>{const s=v==null?"":String(v);const safe=/^[=+\-@\t\r]/.test(s)?"'"+s:s;return `"${safe.replace(/"/g,'""')}"`;};
 const head=["OS","Situação da OS","Cliente","Data da OS","Ocorrência","Descrição","Situação","Registrada por","Registrada em","Resolvida por","Resolvida em","Resolução","Horas até resolver"];
 return [head,...rows.map(r=>[r.orderId,r.orderStatus,r.client,r.date,r.incidentId,r.description,r.status==="open"?"Aberta":"Resolvida",r.reportedBy,r.reportedAt,r.resolvedBy,r.resolvedAt,r.resolution,r.hoursToResolve])].map(line=>line.map(cell).join(";")).join("\r\n");
}
