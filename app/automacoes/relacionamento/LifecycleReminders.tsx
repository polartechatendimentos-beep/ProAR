"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {Bell,RefreshCw} from "lucide-react";
import {reminderBands,reminderLabels,type ReminderBand} from "@/lib/automation-lifecycle-reminders";
import styles from "../automation.module.css";
type Row={kind:"feedback"|"billing";sourceId:string;revision:number;reviewOn:string|null;updatedAt:string;band:ReminderBand};
type Data={summary:Partial<Record<ReminderBand,number>>;rows:Row[];observedAt:string;limit:number};
export default function LifecycleReminders({compact=false,refreshKey=0}:{compact?:boolean;refreshKey?:number}){
 const [band,setBand]=useState<ReminderBand|"all">("all"),[data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(true),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let stopped=false;let controller:AbortController|undefined;
 async function load(){if(stopped||document.visibilityState!=="visible")return;controller?.abort();const a=new AbortController();controller=a;setBusy(true);setError("");try{const r=await fetch("/api/automation/lifecycle/reminders?band="+encodeURIComponent(band),{cache:"no-store",signal:a.signal});const b=await r.json();if(!r.ok)throw Error(b.error);if(!stopped&&!a.signal.aborted)setData(b);}catch(e){if(!stopped&&!a.signal.aborted){setError(e instanceof Error?e.message:"Consulta indisponível.");setData(null);}}finally{if(!stopped&&!a.signal.aborted)setBusy(false);}}
 setData(null);void load();const interval=window.setInterval(()=>void load(),60000);const visible=()=>{if(document.visibilityState==="visible")void load();};document.addEventListener("visibilitychange",visible);return()=>{stopped=true;controller?.abort();clearInterval(interval);document.removeEventListener("visibilitychange",visible);};},[band,refresh,refreshKey]);
 const due=(data?.summary.overdue??0)+(data?.summary.today??0);
 return <section className={styles.panel}><div className={styles.history}><h2><Bell size={17} aria-hidden="true"/> Lembretes internos de relacionamento</h2><button type="button" disabled={busy} onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={15}/> Atualizar</button></div><p>Revisões registradas no acompanhamento. Nenhuma mensagem, cobrança ou notificação externa é enviada. Atualização a cada minuto enquanto a tela estiver visível.</p>
 {error&&<p role="alert" className={styles.error}>{error}</p>}{busy&&!data&&!error&&<p>Consultando lembretes...</p>}
 {data&&<><p role="status">{due} revisão(ões) com prazo até hoje. {data.summary.inconsistent??0} registro(s) exigem conferência do vínculo ou situação.</p><div className={styles.metrics}>{reminderBands.map(k=><article key={k}><strong>{data.summary[k]??0}</strong><span>{reminderLabels[k]}</span></article>)}</div>
 {compact?<Link href="/automacoes/relacionamento">Conferir acompanhamento</Link>:<><label>Filtrar<select value={band} onChange={e=>setBand(e.target.value as ReminderBand|"all")}><option value="all">Todos</option>{reminderBands.map(k=><option key={k} value={k}>{reminderLabels[k]}</option>)}</select></label>{data.rows.length===0&&<p>Nenhum lembrete neste filtro.</p>}{data.rows.map(r=><article key={r.kind+":"+r.sourceId} className={styles.run}><div><b>{r.kind==="billing"?"Financeiro":"Pós-venda"} · {r.sourceId}</b><p>{reminderLabels[r.band]}{r.reviewOn?" • "+r.reviewOn.split("-").reverse().join("/"):""}</p><small>Revisão {r.revision}</small></div></article>)}<small>Até {data.limit} registros no filtro; totais consolidados. Consulte as ações na central abaixo.</small></>}
 <p><small>Consulta: {new Date(data.observedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small></p></>}</section>;
}
