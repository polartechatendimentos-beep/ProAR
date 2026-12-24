"use client";
import {useEffect,useRef,useState} from "react";
import {flowMonitorReason,parseFlowMonitorRows,summarizeFlowMonitor,type FlowMonitorRow} from "@/lib/automation-flow-monitor";
import styles from "./automation.module.css";
const date=(v:string|null)=>v?new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Sem registro";
export default function FlowMonitor(){
 const [days,setDays]=useState<7|30>(7),[rows,setRows]=useState<FlowMonitorRow[]|null>(null),[observed,setObserved]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[filter,setFilter]=useState<"all"|"attention"|"inactive">("all");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function load(){if(request.current)return;const controller=new AbortController();request.current=controller;setBusy(true);setRows(null);setError("");setObserved("");
  try{const response=await fetch("/api/automation/flow-monitor?days="+days,{cache:"no-store",signal:controller.signal});const data=await response.json();const parsed=parseFlowMonitorRows(data.rows);
   if(!response.ok||data.days!==days||!parsed||typeof data.observedAt!=="string"||!Number.isFinite(Date.parse(data.observedAt)))throw Error(data.error||"Monitoramento indisponível.");
   if(!controller.signal.aborted){setRows(parsed);setObserved(data.observedAt);}}
  catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Não foi possível consultar.");}
  finally{if(request.current===controller){request.current=null;if(!controller.signal.aborted)setBusy(false);}}
 }
 const summary=rows?summarizeFlowMonitor(rows):null;
 const visible=rows?.filter(r=>filter==="all"||filter==="attention"&&(r.failed>0||r.overdue>0||r.other>0)||filter==="inactive"&&r.enabled&&r.total===0).sort((a,b)=>b.failed-a.failed||b.overdue-a.overdue||a.name.localeCompare(b.name,"pt-BR"))??[];
 return <section className={styles.panel} id="monitoramento-fluxos"><div className={styles.history}><h2>Monitoramento por fluxo</h2><button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Consultando…":"Consultar execuções"}</button></div><p>Consulta os registros e etapas reais vinculados aos fluxos cadastrados, sem misturar simulações. Não reexecuta automações nem envia mensagens.</p><label>Período<select disabled={busy} value={days} onChange={e=>{setDays(Number(e.target.value) as 7|30);setRows(null);setObserved("");setError("");}}><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select></label>{error&&<p role="alert" className={styles.error}>{error}</p>}
 {summary&&<><div className={styles.metrics}>{[["Fluxos ativos",summary.active],["Com registros reais",summary.withActivity],["Etapas concluídas",summary.completed],["Pendentes / aprovação",summary.pending],["Etapas atrasadas",summary.overdue],["Falhas registradas",summary.failed]].map(([label,value])=><article key={label} data-monitor-tone={label==="Falhas registradas"&&Number(value)>0?"red":label==="Etapas atrasadas"&&Number(value)>0?"amber":"blue"}><strong>{value}</strong><span>{label}</span></article>)}</div><p>{summary.ignored} condições não atendidas · {summary.rejected} decisões rejeitadas · {summary.other} situações sem classificação. Rejeição não é erro técnico.</p><div className={styles.actions} role="group" aria-label="Filtrar fluxos"><button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todos</button><button type="button" aria-pressed={filter==="attention"} onClick={()=>setFilter("attention")}>Requer atenção</button><button type="button" aria-pressed={filter==="inactive"} onClick={()=>setFilter("inactive")}>Ativos sem registros</button></div>
 {visible.map(r=><article key={r.id} className={styles.run}><div><b>{r.name}</b> <small>· {r.enabled?"Ativo":"Inativo"}</small><p>{r.total} registros · {r.completed} concluídos · {r.pending+r.approval} pendentes · {r.overdue} atrasados · {r.failed} falhas · {r.other} sem classificação</p><small>Último registro: {date(r.lastAt)} · {flowMonitorReason(r.lastStatus)}</small></div></article>)}{!visible.length&&<p>Nenhum fluxo neste filtro.</p>}<small>Consulta: {date(observed)}. Ausência de registros ou falhas não confirma funcionamento: o fluxo pode não ter recebido eventos, e falhas do processamento geral aparecem no Monitoramento preventivo.</small></>}</section>;
}
