"use client";
import {useState} from "react";
import {BrainCircuit} from "lucide-react";
import type {Definition} from "@/lib/automation-production";
import {previewCopilotDraft,copilotTemplates,buildCopilotTemplate} from "@/lib/automation-copilot-draft";
import {WORK_STATUSES} from "@/lib/work-status";
import styles from "./automation.module.css";

export default function AutomationCopilot({labels,onApply,disabled,aiPaused}:{aiPaused:boolean;labels:Readonly<Record<string,string>>;onApply:(d:Definition)=>void;disabled:boolean}){
 const [description,setDescription]=useState(""),[draft,setDraft]=useState<Definition|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [facts,setFacts]=useState({status:"",category:"",previousStatus:""});
 const [applied,setApplied]=useState(false);
 const preview=draft?previewCopilotDraft(draft,facts):null;
 async function suggest(){
  if(disabled||busy||aiPaused||description.trim().length<12)return;
  setBusy(true);setError("");setDraft(null);setApplied(false);
  try{
   const response=await fetch("/api/automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"draft_ai",description})});
   const data=await response.json();
   if(!response.ok||!data.draft?.advanced||data.draft.enabled!==false)throw Error(data.error||"Rascunho indisponível.");
   setDraft(data.draft);setFacts({status:"",category:"",previousStatus:""});
  }catch(e){setError(e instanceof Error?e.message:"Sugestão indisponível.");}finally{setBusy(false);}
 }
 return <details className={`${styles.step} ${styles.copilot}`} data-tone="blue">
  <summary><BrainCircuit size={17} aria-hidden="true"/> Copilot — criar automação por descrição</summary>
  <p>Descreva a rotina sem nomes, telefones, documentos ou valores confidenciais. A descrição será enviada à IA configurada para esta empresa. Nenhum registro do ERP será enviado junto.</p>
  {aiPaused&&<p role="status">A IA está pausada. Os modelos locais e o editor manual continuam disponíveis.</p>}
  <label>O que deve acontecer?<textarea value={description} maxLength={1200} disabled={busy||disabled||aiPaused} placeholder="Ex.: ao concluir uma unidade de obra, criar tarefa de conferência das fotos e depois solicitar aprovação do gestor." onChange={e=>setDescription(e.target.value)}/></label>
  <button type="button" disabled={busy||disabled||aiPaused||description.trim().length<12} onClick={()=>void suggest()}>{busy?"Gerando rascunho…":"Gerar rascunho com IA"}</button>
  <h4>Modelos operacionais prontos — sem IA</h4>
  <p>Selecione uma rotina para visualizar um rascunho pausado. Nenhum prazo ou funcionário é definido automaticamente.</p>
  <div className={styles.templateGrid}>{copilotTemplates.filter(t=>Object.hasOwn(labels,t.trigger)).map(t=><button type="button" key={t.id} disabled={disabled||busy} onClick={()=>{try{setDraft(buildCopilotTemplate(t.id,Object.keys(labels)));setFacts({status:t.status,category:"",previousStatus:""});setApplied(false);setError("");}catch{setError("Modelo indisponível para esta versão.");}}}>{t.label}</button>)}</div>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {draft&&draft.advanced&&preview&&<section className={styles.step}>
   <h3>{draft.name}</h3><p>Gatilho: {labels[draft.trigger]??draft.trigger} · Rascunho desativado</p>
   {draft.fromStatus&&<p>Status anterior: {draft.fromStatus}</p>}
   <p>Condições: {draft.advanced.rules.length?draft.advanced.join==="all"?"Todas (E)":"Qualquer (OU)":"Sem filtros"}</p>
   {draft.advanced.rules.map((r,i)=><p key={i}>{r.field==="status"?"Status":"Categoria"} {r.operator==="eq"?"igual a":"diferente de"} {r.equals}</p>)}
   {(["onTrue","onFalse"] as const).map(key=><div key={key}><h4>{key==="onTrue"?"Caminho principal":"Caminho alternativo"}</h4>{draft.advanced![key].length?<ol>{draft.advanced![key].map((s,i)=><li key={i}><b>{s.title}</b> ({s.kind==="approval"?"Aprovação":"Tarefa"})<p>{s.detail}</p><small>Espera: {s.delayMinutes} min · SLA: {s.slaMinutes||"sem prazo"}{s.slaMinutes?" min":""}</small></li>)}</ol>:<p>Nenhuma ação.</p>}</div>)}
   <h4>Prévia local — dados fictícios, sem gravação</h4>
   {draft.trigger.endsWith(".status_alterado")&&<label>Status anterior<input maxLength={120} value={facts.previousStatus} onChange={e=>setFacts({...facts,previousStatus:e.target.value})}/></label>}
   <label>Status de exemplo<input list={draft.trigger.startsWith("unidade_obra.")?"copilot-work-status":undefined} maxLength={120} value={facts.status} onChange={e=>setFacts({...facts,status:e.target.value})}/></label>
   {draft.trigger.startsWith("unidade_obra.")&&<><datalist id="copilot-work-status">{WORK_STATUSES.map(s=><option key={s} value={s}/>)}</datalist><p>Os modelos usam as etapas oficiais do cadastro de obras. Registros legados podem exigir conferência do texto exato do status.</p></>}
   <label>Categoria de exemplo<input maxLength={120} value={facts.category} onChange={e=>setFacts({...facts,category:e.target.value})}/></label>
   <p role="status">{preview.branch==="ignored"?"Status anterior não corresponde.":preview.branch==="main"?"Caminho principal.":"Caminho alternativo."} {preview.steps.length} etapa(s) prevista(s). Nenhuma execução criada.</p>
   <p>Confira os nomes reais dos status, prazos, responsáveis e permissões no editor. A IA não escolhe funcionários e pode interpretar incorretamente a descrição.</p>
   <button type="button" disabled={disabled||busy||applied} onClick={()=>{if(window.confirm("Carregar como novo rascunho? Alterações não salvas no editor atual serão substituídas.")){onApply(draft);setApplied(true);}}}>{applied?"Carregado no editor":"Carregar como novo fluxo pausado"}</button>
  </section>}
 </details>;
}
