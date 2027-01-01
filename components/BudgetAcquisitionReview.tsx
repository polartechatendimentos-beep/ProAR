"use client";
import {useState} from "react";
import {acquisitionEvidence,acquisitionReviewCandidate} from "@/lib/crm-acquisition-review";
import {crmAcquisitionSources} from "@/lib/crm-acquisition-source";
import type {OperationalCommand} from "@/lib/operational-ledger";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
export type BudgetAcquisitionContext={companyId:string;revision:number;customers:Row[];orders:Row[];modules:Record<string,Row[]>;online:boolean;onReview:(command:OperationalCommand)=>Promise<void>};
export function BudgetAcquisitionReview({context}:{context:BudgetAcquisitionContext}){
 const [selected,setSelected]=useState<{id:string;expected:string;revision:number;customerId:string;client:string}|null>(null);
 const [source,setSource]=useState(""),[evidence,setEvidence]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const state={customers:context.customers,serviceOrders:context.orders,moduleRecords:context.modules,_revision:context.revision};
 const candidates=(context.modules.Orçamentos??[]).flatMap(q=>typeof q.id==="string"?[acquisitionReviewCandidate(state,q.id)].filter(c=>c!==null):[]);
 const candidate=selected?acquisitionReviewCandidate(state,selected.id):null;
 const unchanged=Boolean(selected&&candidate?.fingerprint===selected.expected&&context.revision===selected.revision);
 const ready=Boolean(context.online&&unchanged&&source&&evidence&&reason.trim().length>=12&&confirmed&&!busy);
 function choose(id:string){
  const c=acquisitionReviewCandidate(state,id);if(!c)return;
  setSelected({id,expected:c.fingerprint,revision:context.revision,customerId:c.customerId,client:String(c.quote.client||"")});
  setSource("");setEvidence("");setReason("");setConfirmed(false);setNotice("");
 }
 async function save(){
  if(!selected||!ready)return;setBusy(true);setNotice("");
  try{await context.onReview({idempotencyKey:crypto.randomUUID(),action:"crm-source-review",recordId:selected.id,data:{companyId:context.companyId,stateRevision:selected.revision,expected:selected.expected,customerId:selected.customerId,source,evidence,reason:reason.trim(),confirmed:true}});setSelected(null);setNotice("Origem do orçamento conferida e registrada. Nenhum valor ou atendimento foi alterado.");}
  catch(error){setNotice(error instanceof Error?error.message:"Revisão não confirmada. Atualize antes de repetir.");}finally{setBusy(false);}
 }
 if(!candidates.length&&!selected&&!notice)return null;
 return <details className={"panel erp-card "+styles.panel} aria-label="Conferência gerencial de origem" data-crm-source-review=""><summary><strong>Origem comercial a conferir</strong> <span>{candidates.length} orçamento(s)</span></summary>
  <p>Somente orçamentos CRM sem origem definida e ainda não convertidos. Registre a evidência; a declaração original fica na auditoria. Nenhuma mensagem, venda ou cobrança será criada.</p>
  {!context.online&&<p role="status">Reconecte e sincronize para conferir.</p>}
  <label>Orçamento a conferir<select aria-label="Orçamento a conferir" disabled={!context.online||busy} value={selected?.id||""} onChange={event=>event.target.value?choose(event.target.value):(setSelected(null),setNotice(""))}><option value="">Selecione o orçamento</option>{candidates.map(c=><option key={String(c.quote.id)} value={String(c.quote.id)}>{String(c.quote.id)} · {String(c.quote.client||"Cliente")}</option>)}</select></label>
  {selected&&<section aria-label="Revisar origem do orçamento" className="panel"><h3>{selected.id} · {selected.client}</h3>{!unchanged&&<p role="alert">A base mudou. Selecione o orçamento novamente.</p>}
   <div className={styles.filters}><label>Origem confirmada<select value={source} onChange={e=>{setSource(e.target.value);setConfirmed(false);}} disabled={busy}><option value="">Selecione</option>{crmAcquisitionSources.map(v=><option key={v}>{v}</option>)}</select></label>
   <label>Evidência conferida<select value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false);}} disabled={busy}><option value="">Selecione</option>{acquisitionEvidence.map(v=><option key={v}>{v}</option>)}</select></label></div>
   <label>Justificativa interna<input maxLength={240} disabled={busy} value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Referência objetiva, sem dados pessoais sensíveis"/></label>
   <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Conferi a evidência e confirmo a origem deste orçamento.</label>
   <div className={styles.filters}><button type="button" disabled={!ready} onClick={()=>void save()}>{busy?"Confirmando…":"Registrar origem conferida"}</button><button type="button" disabled={busy} onClick={()=>setSelected(null)}>Cancelar</button></div>
  </section>}
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
