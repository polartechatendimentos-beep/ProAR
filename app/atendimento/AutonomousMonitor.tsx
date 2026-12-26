"use client";
import {useEffect,useState} from "react";
import type {autonomousAudit} from "@/lib/proar-autonomous-audit";
import styles from "./workspace.module.css";
type Report=ReturnType<typeof autonomousAudit>;
const names={price:"Preços",offer:"Horários oferecidos",booking:"Respostas de confirmação",handoff:"Revisão humana",other:"Outras respostas"};
const deliveryNames={accepted:"Aceito pelo provedor",delivered:"Entregue ou lido",blocked:"Bloqueado",failed:"Falha",unknown:"Sem confirmação",pending:"Pendente"};
export function AutonomousMonitor({companyId}:{companyId:string}){
 const [days,setDays]=useState<"1"|"7">("1"),[run,setRun]=useState(0),[report,setReport]=useState<Report|null>(null),[error,setError]=useState("");
 useEffect(()=>{const controller=new AbortController();setReport(null);setError("");
  void fetch("/api/atendimento/ia-audit?days="+days,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Monitor indisponível.");if(!controller.signal.aborted)setReport(d);}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Monitor indisponível.");});
  return()=>controller.abort();},[companyId,days,run]);
 return <section className={styles.panel} aria-label="Monitor ProAR IA"><span className={styles.badge}>PROAR IA • EXECUÇÕES</span><h2>Monitor de atendimento autônomo</h2><div className={styles.actions}><label>Período<select value={days} onChange={e=>setDays(e.target.value as "1"|"7")}><option value="1">Últimas 24 horas</option><option value="7">Últimos 7 dias</option></select></label><button onClick={()=>setRun(n=>n+1)}>Atualizar</button></div>{error?<p role="alert">{error}</p>:!report?<p role="status">Consultando histórico...</p>:<>
 <p><strong>{report.configuration.enabled&&report.configuration.botEnabled?"Modo configurado":"Modo desativado"}</strong> • {report.configuration.testMode?"Número de teste":"Sem número de teste"} • {report.configuration.authorizedServices} serviços • tabela {report.configuration.table}</p>
 <small>{report.partial?"Consulta parcial: últimas 200 conversas, contagens não representam toda a base.":report.conversations+" conversas consultadas"} • {new Date(report.checkedAt).toLocaleString("pt-BR")}</small>
 <div className={styles.contextStats}>{(Object.keys(names) as (keyof typeof names)[]).map(k=><span key={k}>{names[k]}: {report.counts[k]}</span>)}<span>OS gravadas: {report.bookedOrders===null?"Não confirmado":report.bookedOrders}</span></div>
 <div className={styles.contextStats}>{(Object.keys(deliveryNames) as (keyof typeof deliveryNames)[]).map(k=><span key={k} style={{color:k==="failed"||k==="unknown"?"#f87171":k==="blocked"||k==="pending"?"#f59e0b":undefined}}>{deliveryNames[k]}: {report.deliveries[k]}</span>)}</div>
 <details><summary>Execuções recentes ({report.events.length} de {report.totalEvents})</summary>{report.events.map((r,i)=><p key={i}>{names[r.kind]} • {deliveryNames[r.delivery]} • {r.contact} • {new Date(r.at).toLocaleString("pt-BR")}</p>)}</details>
 <details><summary>OS registradas pela ProAR IA</summary>{report.bookedOrders===null?<p>Base operacional indisponível.</p>:report.orders.length?report.orders.map(o=><p key={o.id}><a href={"/?tab=os&registro="+encodeURIComponent(o.id)}>{o.id}</a> • {o.status} • {o.date} {o.time}</p>):<p>Nenhuma OS confirmada no período.</p>}</details><small>{report.notice} Não há reenvio automático de falhas.</small>
 </>}</section>;
}
