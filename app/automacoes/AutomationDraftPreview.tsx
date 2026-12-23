"use client";
import {useState} from "react";
import type {Definition} from "@/lib/automation-definition";
import {previewAutomationDraft} from "@/lib/automation-draft-preview";
import styles from "./automation.module.css";

const reasons={
 unchanged:"O status anterior é igual ao de destino. Isso não gera transição.",
 previous_mismatch:"O status anterior de exemplo não corresponde ao filtro.",
 condition_mismatch:"O exemplo não atende à condição do fluxo.",
 no_steps:"Não há etapas configuradas para esse caminho.",
};
export default function AutomationDraftPreview({draft}:{draft:Definition}){
 const [status,setStatus]=useState(""),[category,setCategory]=useState(""),[previousStatus,setPreviousStatus]=useState("");
 const [sample,setSample]=useState<{draft:Definition;status:string;category:string;previousStatus:string}|null>(null);
 const current=sample?.draft===draft&&sample.status===status&&sample.category===category&&sample.previousStatus===previousStatus;
 let result:ReturnType<typeof previewAutomationDraft>|undefined,error="";
 if(current){
  try{result=previewAutomationDraft(draft,{status,category,previousStatus});}
  catch(e){error=e instanceof Error?e.message:"Não foi possível montar a prévia.";}
 }
 return <details className={styles.test}>
  <summary>Simular sem salvar</summary>
  <p>Use dados fictícios. A prévia roda neste navegador: não registra teste, não cria tarefa nem chama integrações.</p>
  {draft.trigger.endsWith(".status_alterado")&&<label>Status anterior do exemplo<input maxLength={120} value={previousStatus} onChange={e=>setPreviousStatus(e.target.value)}/></label>}
  <label>Status do exemplo<input maxLength={120} value={status} onChange={e=>setStatus(e.target.value)}/></label>
  <label>Categoria do exemplo<input maxLength={120} value={category} onChange={e=>setCategory(e.target.value)}/></label>
  <button type="button" onClick={()=>setSample({draft,status,category,previousStatus})}>Ver resultado</button>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {!current&&sample&&<p>Os dados mudaram. Gere uma nova prévia.</p>}
  {result&&<div role="status">
   <p><strong>{result.branch==="main"?"Caminho principal":result.branch==="alternative"?"Caminho alternativo":"Nenhuma ação prevista"}</strong></p>
   {!result.enabled&&<p>O fluxo está desativado neste rascunho. O resultado é apenas ilustrativo.</p>}
   {result.reason&&<p>{reasons[result.reason]}</p>}
   {result.steps.length>0&&<ol>{result.steps.map((step,i)=><li key={i}>
    <strong>{step.title}</strong> • {step.kind==="approval"?"Aprovação necessária":"Tarefa interna"}{step.delayMinutes>0?` • Espera de ${step.delayMinutes} min antes da etapa`:""}{step.slaMinutes>0?` • Prazo de ${step.slaMinutes} min após a abertura`:""}
   </li>)}</ol>}
   {result.steps.length>1&&<p>Cada etapa depende da anterior. Rejeitar uma aprovação interrompe o processo.</p>}
  </div>}
 </details>;
}
