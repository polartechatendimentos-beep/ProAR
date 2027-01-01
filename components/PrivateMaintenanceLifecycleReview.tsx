"use client";
import {useMemo,useState} from "react";
import {PRIVATE_PLAN_LIFECYCLE_MODULE,privatePlanLifecycleSnapshot,lifecycleEvidence,lifecycleIntents} from "@/lib/private-maintenance-lifecycle";
import {sameOptionImport} from "@/lib/budget-option-import";
import type {OperationalCommand} from "@/lib/operational-ledger";
import {PrivateMaintenanceDecisionPreview} from "./PrivateMaintenanceDecisionPreview";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
type Snapshot=ReturnType<typeof privatePlanLifecycleSnapshot>;
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const date=(iso:string)=>iso?iso.split("-").reverse().join("/"):"A definir";
export function PrivateMaintenanceLifecycleReview({companyId,stateRevision,dataStatus,activationId,orders,modules,onOperation}:{companyId:string;stateRevision:number;dataStatus:"synced"|"offline"|"pending";activationId:string;orders:Row[];modules:Record<string,Row[]>;onOperation:(command:OperationalCommand)=>Promise<void>}){
 const [review,setReview]=useState<{revision:number;snapshot:Snapshot}|null>(null);
 const [intent,setIntent]=useState(""),[evidence,setEvidence]=useState(""),[reference,setReference]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[feedback,setFeedback]=useState("");
 const current=useMemo(()=>{try{return {snapshot:privatePlanLifecycleSnapshot({serviceOrders:orders,moduleRecords:modules},activationId),error:""};}catch(error){return {snapshot:null,error:error instanceof Error?error.message:"Vínculos não confirmados."};}},[orders,modules,activationId]);
 const snapshot=current.snapshot;
 const records=(modules[PRIVATE_PLAN_LIFECYCLE_MODULE]||[]).filter(row=>row.activationId===activationId).slice().reverse();
 const valid=!!(snapshot&&review&&review.revision===stateRevision&&sameOptionImport(review.snapshot,snapshot)&&dataStatus==="synced");
 const allowed=valid&&!!intent&&!!evidence&&reference.trim().length>=4&&reason.trim().length>=12&&confirmed&&!saving;
 async function save(){
  if(!allowed||!review)return;setSaving(true);setFeedback("");
  try{await onOperation({action:"private-plan-lifecycle-review",idempotencyKey:"plan-lifecycle-"+crypto.randomUUID(),data:{companyId,stateRevision:review.revision,activationId,intent,evidence,reference:reference.trim(),reason:reason.trim(),confirmed:true,snapshot:review.snapshot}});setFeedback("Conferência registrada. Nenhuma mensalidade, visita ou vigência foi alterada.");setConfirmed(false);setReview(null);}
  catch(error){setFeedback(error instanceof Error?error.message:"Revisão não confirmada. Confira o histórico.");}finally{setSaving(false);}
 }
 return <details className={styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Revisão de vigência anual"><summary><strong>Renovação ou cancelamento</strong><span>Conferência gerencial, sem alteração</span></summary>
 <p>Confira a situação real de cada parcela e visita, antes de decidir. Registrar a revisão não renova nem cancela o plano, não estorna pagamentos e não cria OS.</p>
 {current.error&&<p role="alert">{current.error}</p>}
 {snapshot&&<section aria-label="Situação atual do plano anual">
 <p>Vigência <b>{date(snapshot.startDate)} a {date(snapshot.endDate)}</b></p>
 <div className={styles.costGrid}><div><span>Total nominal</span><strong>{money(snapshot.totalCents)}</strong></div><div><span>Principal baixado</span><strong>{money(snapshot.settledCents)}</strong></div><div><span>Saldo em aberto</span><strong>{money(snapshot.openCents)}</strong></div><div><span>Cancelado</span><strong>{money(snapshot.canceledCents)}</strong></div></div>
 <h4>Mensalidades vinculadas</h4><div className={styles.costGrid}>{snapshot.titles.map(t=><div key={t.id}><strong>{t.number}/12 · {date(t.dueDate)}</strong><span>{t.situation} · {money(t.amountCents)}</span><small>Baixado {money(t.settledCents)} • Aberto {money(t.openCents)}</small></div>)}</div>
 <h4>Visitas vinculadas</h4><div className={styles.costGrid}>{snapshot.visits.map(v=><div key={v.id}><strong>{v.id} · {v.status}</strong><span>Alvo {date(v.targetDate)}</span><small>{v.date&&v.time&&!/rascunho|cancelad/i.test(v.status)?date(v.date)+" às "+v.time+" · "+(v.tech||"Técnico a conferir"):"Sem agendamento confirmado"}</small></div>)}</div>
 <button type="button" className="outline-btn" disabled={saving||dataStatus!=="synced"} onClick={()=>{setReview({revision:stateRevision,snapshot});setConfirmed(false);setFeedback("");}}>Conferir situação atual</button>
 {review&&!valid&&<p role="alert">A base mudou ou está offline. Confira novamente.</p>}
 <div className={styles.costGrid}>
 <label>Intenção da revisão<select disabled={!valid||saving} value={intent} onChange={e=>{setIntent(e.target.value);setConfirmed(false);}}><option value="">Selecione</option>{lifecycleIntents.map(i=><option key={i}>{i}</option>)}</select></label>
 <label>Evidência da revisão<select disabled={!valid||saving} value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false);}}><option value="">Selecione</option>{lifecycleEvidence.map(i=><option key={i}>{i}</option>)}</select></label>
 <label>Referência da evidência<input disabled={!valid||saving} value={reference} maxLength={100} onChange={e=>{setReference(e.target.value);setConfirmed(false);}}/></label>
 <label>Motivo da revisão<input disabled={!valid||saving} value={reason} maxLength={240} onChange={e=>{setReason(e.target.value);setConfirmed(false);}}/></label>
 </div>
 <label><input type="checkbox" disabled={!valid||saving} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo somente o registro da conferência, sem alteração do plano.</label>
 <button type="button" className="primary-btn" disabled={!allowed} onClick={()=>void save()}>{saving?"Registrando…":"Registrar revisão de vigência"}</button>
 </section>}
 {records.length>0&&<section aria-label="Histórico de revisões de vigência"><h4>Histórico de conferências ({records.length})</h4>{records.slice(0,10).map(r=><details key={String(r.id)}><summary>{String(r.intent)} · {String(r.reviewedBy)} · {new Date(String(r.reviewedAt)).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</summary><p>{String(r.status)} · {String(r.evidence)} · {String(r.reference)}</p><p>{String(r.reason)}</p>{r.snapshot!==null&&typeof r.snapshot==="object"&&<p>Saldo na conferência: {money(Number((r.snapshot as Snapshot).openCents))} · Principal baixado: {money(Number((r.snapshot as Snapshot).settledCents))}</p>}</details>)}</section>}
 {records.length>0&&<PrivateMaintenanceDecisionPreview activationId={activationId} orders={orders} modules={modules} dataStatus={dataStatus}/>}
 {feedback&&<p role="status">{feedback}</p>}
 </details>;
}
