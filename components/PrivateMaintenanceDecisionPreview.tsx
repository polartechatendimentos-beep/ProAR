"use client";
import {useMemo,useState} from "react";
import {previewPrivatePlanDecision} from "@/lib/private-maintenance-decision-preview";
import {PRIVATE_PLAN_LIFECYCLE_MODULE} from "@/lib/private-maintenance-lifecycle";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const money=(centavos:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(centavos/100);
const date=(iso:string)=>iso.split("-").reverse().join("/");
export function PrivateMaintenanceDecisionPreview({activationId,orders,modules,dataStatus}:{activationId:string;orders:Row[];modules:Record<string,Row[]>;dataStatus:"synced"|"offline"|"pending"}){
 const [intent,setIntent]=useState<"Cancelamento"|"Renovação">("Cancelamento"),[effectiveDate,setEffectiveDate]=useState(""),[requested,setRequested]=useState(false);
 const latest=(modules[PRIVATE_PLAN_LIFECYCLE_MODULE]||[]).filter(r=>r.activationId===activationId).at(-1);
 const result=useMemo(()=>{if(!requested)return {preview:null,error:""};if(dataStatus!=="synced")return {preview:null,error:"Atualize a base antes de simular a decisão."};
  try{const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());return {preview:previewPrivatePlanDecision({serviceOrders:orders,moduleRecords:modules},activationId,intent,effectiveDate,today),error:""};}catch(error){return {preview:null,error:error instanceof Error?error.message:"Não foi possível conferir a decisão."};}},[requested,intent,effectiveDate,activationId,orders,modules,dataStatus]);
 const p=result.preview;
 return <details className={styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Prévia de decisão de vigência"><summary><strong>Simular decisão de vigência</strong><span>Somente consulta</span></summary>
 <p>Veja os registros a preservar e os pontos a conferir. Esta simulação não cancela, renova nem altera o sistema.</p>
 {latest?<p>Última conferência: <b>{String(latest.intent)}</b> · {String(latest.reviewedBy)}.</p>:<p role="note">Registre a conferência gerencial antes de simular.</p>}
 <div className={styles.costGrid}><label>Decisão simulada<select value={intent} onChange={e=>{setIntent(e.target.value==="Renovação"?"Renovação":"Cancelamento");setRequested(false);}}><option>Cancelamento</option><option>Renovação</option></select></label><label>Data proposta<input type="date" aria-label="Data proposta da decisão" value={effectiveDate} onChange={e=>{setEffectiveDate(e.target.value);setRequested(false);}}/></label></div>
 <button type="button" className="outline-btn" disabled={!latest||!effectiveDate||dataStatus!=="synced"} onClick={()=>setRequested(true)}>Simular decisão</button>
 {result.error&&<p role="alert">{result.error}</p>}
 {p&&<section aria-label="Resultado da simulação de vigência"><h4>{p.intent} · {date(p.effectiveDate)} · Não gravado</h4>
 {p.intent==="Renovação"&&<p>Primeira data possível da nova vigência: <b>{date(p.nextStart)}</b>. Nenhum valor reajustado ou plano novo confirmado.</p>}
 <div className={styles.costGrid}><div><span>Saldo atual em aberto</span><b>{money(p.snapshot.openCents)}</b></div><div><span>Em aberto a preservar/conferir</span><b>{money(p.protectedOpenCents)}</b></div><div><span>Cobrança futura a avaliar</span><b>{money(p.futureOpenCents)}</b><small>Não representa desconto, baixa ou cancelamento.</small></div></div>
 <h4>12 mensalidades</h4><div className={styles.costGrid}>{p.titles.map(t=><div key={t.id}><strong>{t.number}/12 · {date(t.dueDate)} · {t.situation}</strong><span>{t.disposition} · {money(t.openCents)}</span><small>{t.reason}</small></div>)}</div>
 <h4>2 visitas</h4><div className={styles.costGrid}>{p.visits.map(v=><div key={v.id}><strong>{v.id} · {v.status}</strong><span>{v.disposition}</span><small>{v.reason}</small></div>)}</div>
 {p.blockers.map(b=><p role="note" key={b}>{b}</p>)}
 </section>}
 </details>;
}
