"use client";
import {useEffect,useState} from "react";
import type {OwnerAttendanceMetrics} from "@/lib/mobile-owner-attendance";
import styles from "./ProARFieldMobile.module.css";
export function MobileOwnerAttendance({scope}:{scope:string}){
 const company=scope.slice(0,scope.lastIndexOf(":"));
 const [data,setData]=useState<OwnerAttendanceMetrics|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(true),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();let active=true;
  const timer=window.setTimeout(()=>controller.abort(),15000);
  void (async()=>{
   try{
    if(!company)throw Error("Empresa não confirmada.");
    const res=await fetch("/api/mobile/owner-attendance",{headers:{"X-Proar-Company-ID":company},cache:"no-store",signal:controller.signal});
    const d=await res.json();
    if(!res.ok||d.companyId!==company||!d.queue||!d.satisfaction||!Array.isArray(d.queue.channels)||!Number.isFinite(Date.parse(d.checkedAt)))throw Error(d.error||"Indicadores indisponíveis.");
    if(controller.signal.aborted)throw Error("Consulta interrompida.");
    if(active)setData(d);
   }catch(e){if(active)setError(controller.signal.aborted?"A consulta demorou. Tente novamente.":e instanceof Error?e.message:"Indicadores indisponíveis.");}
   finally{window.clearTimeout(timer);if(active)setBusy(false);}
  })();
  return()=>{active=false;window.clearTimeout(timer);controller.abort();};
 },[company,refresh]);
 const count=(v:number|null)=>v===null?"—":String(v);
 const q=data?.queue,s=data?.satisfaction,c=data?.coverage;
 return <section aria-label="Atendimento e satisfação do gestor">
  <div className={styles.ownerAttendanceTitle}><h3>Atendimento e satisfação</h3><button type="button" disabled={busy} onClick={()=>{setBusy(true);setData(null);setError("");setRefresh(v=>v+1);}}>{busy?"Consultando…":"Atualizar"}</button></div>
  {busy&&<p role="status">Consultando números de WhatsApp e avaliações…</p>}{error&&<p role="alert">{error}</p>}
  {data&&q&&s&&<>
   {q.available?<><div className={styles.metrics}>
    <div><strong>{count(q.waiting)}</strong><span>Conversas sem resposta humana</span></div>
    <div><strong>{count(q.uniqueContacts)}</strong><span>Contatos distintos em espera</span></div>
    <div><strong>{count(q.urgent)}</strong><span>Urgentes</span></div>
    <div><strong>{count(q.over30)}</strong><span>Mais de 30 min úteis</span></div>
   </div><p className={styles.subtitle}>{q.verified} conversas com origem comprovada · setores autorizados. {q.slaUnknown>0&&q.slaUnknown+" sem expediente comprovado; não contam como atraso."}</p>
   {!q.complete&&<p className={styles.warning}>Fila parcial: {q.review>0?`${q.review} ${q.review===1?"registro":"registros"} a conferir.`:"Há canais ou páginas não consultados."}</p>}
   <details><summary>Consulta por número</summary><ul>{q.channels.filter(c=>c.state!=="unconfigured").map(c=><li key={c.channel}>{c.numberSuffix?"Final "+c.numberSuffix:"Canal "+(c.channel==="principal"?"principal":c.channel)}: {c.waiting===null?"Não confirmado":c.waiting+" aguardando"} · {c.state==="complete"?"Consultado":c.state==="partial"?"Parcial":c.state==="conflict"?"Número em conflito":"Indisponível"}</li>)}</ul></details>
   </>:<p role="status">Fila indisponível. Nenhum total foi estimado.</p>}
   <h4>Satisfação no mês</h4>{s.available?<><div className={styles.metrics}><div><strong>{s.count}</strong><span>Respostas válidas</span></div><div><strong>{s.average===null?"—":s.average.toLocaleString("pt-BR")+"/10"}</strong><span>Nota média</span></div><div><strong>{count(s.score)}</strong><span>NPS (−100 a 100)</span></div></div>
    {!s.complete&&<p className={styles.warning}>Avaliações parciais: {s.review} {s.review===1?"vínculo":"vínculos"} a conferir.</p>}{s.count===0&&<p className={styles.subtitle}>Sem nota comprovada no mês.</p>}
   </>:<p role="status">Fonte das avaliações indisponível.</p>}
   <h4>Cobertura das pesquisas nas OS concluídas no mês</h4>
   {c?.available?<><div className={styles.metrics}>
    <div><strong>{count(c.completed)}</strong><span>OS concluídas com data comprovada</span></div>
    <div><strong>{count(c.enabled)}</strong><span>Pesquisas habilitadas e verificadas</span></div>
    <div><strong>{count(c.answered)}</strong><span>OS desse grupo avaliadas</span></div>
    <div><strong>{c.coveragePct===null?"—":c.coveragePct+"%"}</strong><span>Cobertura das pesquisas</span></div>
    <div><strong>{c.responsePct===null?"—":c.responsePct+"%"}</strong><span>Taxa de resposta das pesquisas habilitadas</span></div>
   </div>{!c.complete&&<p className={styles.warning}>Base parcial: {c.review} {c.review===1?"vínculo ou data":"vínculos ou datas"} a conferir. Percentuais indisponíveis.</p>}
   <p className={styles.subtitle}>Considera a data real de conclusão, não a data agendada. Pesquisa habilitada não significa convite enviado.</p></>:<p role="status">Cobertura indisponível: base de OS não confirmada.</p>}
   <small className={styles.subtitle}>Consulta em {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}. Avaliações internas pelo link da OS, não avaliações do Google.</small>
  </>}
 </section>;
}
