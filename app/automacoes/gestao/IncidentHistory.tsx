"use client";
import {useState} from "react";
import styles from "../automation.module.css";
type Row={orderId:string;orderStatus:string;client:string;date:string|null;incidentId:string;description:string;status:"open"|"resolved";reportedBy:string;reportedAt:string;resolvedBy:string|null;resolvedAt:string|null;resolution:string|null;hoursToResolve:number|null;orderClosed:boolean};
type Data={summary:{total:number;open:number;resolved:number;openOnClosedOrders:number;medianHoursToResolve:number|null;needsReview:number};recurrentClients:{client:string;count:number}[];review:{orderId:string;orderStatus:string}[];rows:Row[];limit:number;persisted:false};
const when=(iso:string|null)=>iso?new Date(iso).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"";
/** V80 — histórico centralizado de ocorrências de todas as OS (somente leitura). */
export default function IncidentHistory(){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [status,setStatus]=useState("all"),[from,setFrom]=useState(""),[to,setTo]=useState(""),[query,setQuery]=useState("");
 const params=()=>new URLSearchParams(Object.entries({status,from,to,q:query.trim()}).filter(([,v])=>v&&v!=="all")).toString();
 async function load(){setBusy(true);setError("");try{const r=await fetch(`/api/automation/incidents?${params()}`,{cache:"no-store"}),b=await r.json();if(!r.ok||b.persisted!==false||!Array.isArray(b.rows))throw Error(b.error||"Consulta não confirmada.");setData(b);}catch(e){setData(null);setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}}
 return <section className={styles.panel}><h2>Histórico de ocorrências</h2><p>Todas as ocorrências e não conformidades registradas nas OS, inclusive concluídas e canceladas. A resolução continua sendo feita na própria OS, por supervisor diferente de quem registrou.</p>
  <form onSubmit={e=>{e.preventDefault();void load();}}>
   <label>Situação<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todas</option><option value="open">Abertas</option><option value="resolved">Resolvidas</option></select></label>
   <label>Registradas de<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label>até<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   <label>Buscar (OS, cliente ou texto)<input maxLength={120} value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <button type="submit" disabled={busy}>{busy?"Consultando…":"Consultar histórico"}</button>
  </form>
  {error&&<p role="alert">{error}</p>}
  {data&&<>
   <div className={styles.metrics}><article><strong>{data.summary.total}</strong><span>Ocorrências no filtro</span></article><article><strong>{data.summary.open}</strong><span>Abertas</span></article><article><strong>{data.summary.resolved}</strong><span>Resolvidas</span></article><article><strong>{data.summary.openOnClosedOrders}</strong><span>Abertas em OS já encerrada</span></article><article><strong>{data.summary.medianHoursToResolve??"—"}</strong><span>Mediana de horas até resolver</span></article><article><strong>{data.summary.needsReview}</strong><span>OS com histórico a conferir</span></article></div>
   {data.recurrentClients.length>0&&<p>Clientes com ocorrências recorrentes: {data.recurrentClients.map(c=>`${c.client} (${c.count})`).join(" • ")}</p>}
   {data.review.length>0&&<p role="alert">Conferir histórico inválido ou resolução sem supervisor independente: {data.review.map(r=>`OS ${r.orderId}`).join(", ")}.</p>}
   {data.rows.map(r=><article className={styles.run} key={r.orderId+":"+r.incidentId}><div><b>OS {r.orderId} • {r.status==="open"?"Aberta":"Resolvida"}{r.status==="open"&&r.orderClosed?" • OS já encerrada":""}</b><p>{r.client||"Cliente não informado"} • {r.orderStatus}{r.date?" • "+r.date:""}</p><p>{r.description}</p><small>Registrada por {r.reportedBy} em {when(r.reportedAt)}{r.resolvedBy?` • Resolvida por ${r.resolvedBy} em ${when(r.resolvedAt)}${r.hoursToResolve!==null?` (${r.hoursToResolve} h)`:""}`:""}</small>{r.resolution&&<p>Resolução: {r.resolution}</p>}</div></article>)}
   {!data.rows.length&&<p>Nenhuma ocorrência no filtro selecionado.</p>}
   {data.rows.length>=data.limit&&<small>Exibição limitada a {data.limit} ocorrências; refine o filtro.</small>}
   <p><a href={`/api/automation/incidents?${params()}${params()?"&":""}format=csv`}>Exportar CSV do filtro</a></p>
   <small>Consulta somente leitura. Nenhuma ocorrência foi alterada.</small>
  </>}
 </section>;
}
