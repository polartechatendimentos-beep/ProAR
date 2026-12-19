"use client";
import {useEffect,useRef,useState} from "react";
import type {crmRetentionReport,RetentionDays} from "@/lib/chatdesk-retention";
import styles from "./workspace.module.css";
type Report=ReturnType<typeof crmRetentionReport>;

const date=(value:string)=>value.split("-").reverse().join("/");
const percent=new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
export function CustomerRetentionReport({companyId}:{companyId:string}){
 const [days,setDays]=useState<RetentionDays>(30),[report,setReport]=useState<Report|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
 async function load(){
  if(pending.current)return;
  const controller=new AbortController();pending.current=controller;setReport(null);setError("");setBusy(true);
  try{
   const response=await fetch("/api/atendimento/crm?report=retention&days="+days,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const body=await response.json();
   if(!response.ok||body.companyId!==companyId)throw Error(body.error||"Consulta indisponível.");
   if(!controller.signal.aborted)setReport(body.report);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 return <section className={styles.crmSourceSummary} aria-label="Recorrência por fonte">
  <h3>Recorrência por fonte</h3>
  <p>Compara duas janelas do mesmo tamanho: clientes com registros identificados nas duas. Não mede pagamento nem renovação contratual.</p>
  <label>Período <select value={days} disabled={busy} onChange={e=>{setDays(Number(e.target.value) as RetentionDays);setReport(null);setError("");}}><option value={30}>30 dias</option><option value={60}>60 dias</option><option value={90}>90 dias</option></select></label>{" "}
  <button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Consultando…":"Comparar períodos"}</button>
  {error&&<p role="alert">{error}</p>}
  {report&&<>
   <p>Anterior: {date(report.windows.previous.from)} a {date(report.windows.previous.to)}. Atual: {date(report.windows.current.from)} a {date(report.windows.current.to)}.</p>
   <dl>{([["OS com conclusão datada",report.orders],["Pedidos confirmados no PDV",report.sales],["Contratos privados por vigência cadastrada",report.contracts]] as const).map(([name,metrics])=><div key={name}>
    <dt><b>{name}</b></dt>
    <dd>{metrics?<>{metrics.priorCustomers} clientes no anterior · {metrics.currentCustomers} no atual · {metrics.retained} em ambos. Recorrência: {metrics.retention===null?"Sem base anterior":percent.format(metrics.retention)}. Registros sem identificação ou data válida na fonte consultada: {metrics.excluded}.</>:"Fonte indisponível para este recorte."}</dd>
   </div>)}</dl>
  </>}
 </section>;
}
