"use client";
import {useMemo,useState} from "react";
import {PRIVATE_PLAN_MODULE} from "@/lib/private-maintenance-plan-draft";
import {planApprovalEvidence,planGenerationPreview} from "@/lib/private-maintenance-activation";
import type {OperationalCommand} from "@/lib/operational-ledger";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const date=(iso:string)=>iso.split("-").reverse().join("/");
export function PrivateMaintenanceActivationReview({companyId,stateRevision,dataStatus,customers,orders,modules,onOperation}:{companyId:string;stateRevision:number;dataStatus:"synced"|"offline"|"pending";customers:Row[];orders:Row[];modules:Record<string,Row[]>;onOperation:(command:OperationalCommand)=>Promise<void>}){
 const [draftId,setDraftId]=useState(""),[reviewRevision,setReviewRevision]=useState<number|null>(null),[evidence,setEvidence]=useState(""),[reference,setReference]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[pmocReviewed,setPmocReviewed]=useState(false),[saving,setSaving]=useState(false),[feedback,setFeedback]=useState("");
 const drafts=useMemo(()=>[...new Map((modules[PRIVATE_PLAN_MODULE]||[]).slice().sort((a,b)=>Number(a.version)-Number(b.version)).map(row=>[row.contractId,row])).values()],[modules]);
 const current=useMemo(()=>{if(!draftId||reviewRevision===null)return {plan:null,error:""};try{
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  return {plan:planGenerationPreview({customers,serviceOrders:orders,moduleRecords:modules},draftId,today),error:""};
 }catch(error){return {plan:null,error:error instanceof Error?error.message:"Não foi possível conferir."};}},[draftId,reviewRevision,customers,orders,modules]);
 const plan=current.plan;
 const allowed=!!(plan&&!plan.review&&!plan.blockers.length&&reviewRevision===stateRevision&&dataStatus==="synced"&&confirmed&&(!plan.otherPlans||pmocReviewed)&&planApprovalEvidence.some(v=>v===evidence)&&reference.trim().length>=4&&reason.trim().length>=12&&!saving);
 async function save(){
  if(!allowed||!plan)return;setSaving(true);setFeedback("");
  try{await onOperation({action:"private-plan-review",idempotencyKey:"plan-review-"+crypto.randomUUID(),data:{companyId,stateRevision,draftId:plan.draftId,draftVersion:plan.draftVersion,contractId:plan.contractId,customerId:plan.customerId,totalCents:plan.totalCents,evidence,reference:reference.trim(),reason:reason.trim(),confirmed:true,pmocReviewed}});setFeedback("Conferência registrada. O plano não foi ativado e nenhum título ou OS foi criado.");setConfirmed(false);}
  catch(error){setFeedback(error instanceof Error?error.message:"Conferência não confirmada.");}finally{setSaving(false);}
 }
 return <details className={"panel "+styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Conferência de ativação anual"><summary><strong>Conferência de ativação anual</strong><span>Antes de gerar OS e títulos</span></summary>
 <p>Confira o aceite do cliente e as referências previstas. A aprovação desta etapa não ativa o contrato, não reserva horário e não cria cobranças.</p>
 <label>Rascunho registrado<select disabled={saving} value={draftId} onChange={e=>{setDraftId(e.target.value);setReviewRevision(null);setConfirmed(false);setPmocReviewed(false);setEvidence("");setReference("");setReason("");setFeedback("");}}><option value="">Selecione</option>{drafts.map(row=><option key={String(row.id)} value={String(row.id)}>{String(row.contractId)} · {String(row.customerName).toLocaleUpperCase("pt-BR")} · revisão {String(row.version)}</option>)}</select></label>
 <button type="button" className="outline-btn" disabled={!draftId||saving} onClick={()=>{setReviewRevision(stateRevision);setConfirmed(false);setPmocReviewed(false);setFeedback("");}}>Conferir geração prevista</button>
 {current.error&&<p role="alert">{current.error}</p>}
 {plan&&<section aria-label="Geração prevista do plano">
 <h3>{plan.customerName.toLocaleUpperCase("pt-BR")} · {plan.contractId}</h3><p>Revisão {plan.draftVersion} · vigência {date(plan.startDate)} a {date(plan.endDate)} · total previsto <b>{money(plan.totalCents)}</b></p>
 {plan.blockers.map(blocker=><p role="alert" key={blocker}>{blocker}</p>)}
 <h4>12 títulos a receber (não gerados)</h4><div className={styles.costGrid}>{plan.titleRows.map(v=><div key={v.reference}><strong>{v.number}/12 · {date(v.dueDate)}</strong><span>{money(v.amountCents)}</span><small>{v.reference}</small></div>)}</div>
 <h4>2 visitas a programar (não agendadas)</h4><div className={styles.costGrid}>{plan.visitRows.map(v=><div key={v.reference}><strong>Visita {v.number} · alvo {date(v.targetDate)}</strong><span>{v.service} · {v.equipmentCount} equipamento(s)</span><small>{v.scope}</small><small>Dia, horário e técnico a definir. {v.weekend?"Data-alvo em fim de semana.":""}</small></div>)}</div>
 {plan.review?<p role="status">Conferido para geração por {String(plan.review.reviewedBy)}. Nenhum título ou OS criado.</p>:<>
 {dataStatus!=="synced"||reviewRevision!==stateRevision?<p role="note">Atualize a base e confira novamente os dados.</p>:null}
 <div className={styles.costGrid}>
 <label>Evidência de aceite<select disabled={saving} value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false);}}><option value="">Selecione</option>{planApprovalEvidence.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Referência do aceite<input disabled={saving} value={reference} maxLength={100} onChange={e=>{setReference(e.target.value);setConfirmed(false);}}/></label>
 <label>Motivo da conferência<input disabled={saving} value={reason} maxLength={240} onChange={e=>{setReason(e.target.value);setConfirmed(false);}}/></label>
 </div>
 {plan.otherPlans>0&&<label><input disabled={saving} type="checkbox" checked={pmocReviewed} onChange={e=>{setPmocReviewed(e.target.checked);setConfirmed(false);}}/>Conferi outros planos PMOC do cliente.</label>}
 <label><input disabled={saving} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo o aceite e o plano previsto. Registrar somente a conferência.</label>
 <button type="button" className="primary-btn" disabled={!allowed} onClick={()=>void save()}>{saving?"Registrando…":"Registrar conferência anual"}</button></>}
 {feedback&&<p role="status">{feedback}</p>}
 </section>}
 </details>;
}
