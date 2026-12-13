"use client";
import {useState} from "react";
import {checklistItems,criticalities,reviewChecklist,type Criticality,type ChecklistAnswer} from "@/lib/automation-asset-checklist";
import styles from "../automation.module.css";
import {ChecklistSubmission} from "./ChecklistReviewCenter";
import {validContextHash,type ReviewContext} from "@/lib/automation-checklist-submission";
const labels:Record<Criticality,string>={unclassified:"Não classificado",normal:"Normal",high:"Alta",critical:"Crítica"};
const fresh=():ChecklistAnswer[]=>checklistItems.map(i=>({id:i.id,status:"pending",note:""}));
type Review=ReturnType<typeof reviewChecklist>;
export default function AssetChecklist({assetId}:{assetId:string}){
 const [orderId,setOrderId]=useState(""),[context,setContext]=useState<ReviewContext|null>(null),[criticality,setCriticality]=useState<Criticality>("unclassified"),[reason,setReason]=useState(""),[answers,setAnswers]=useState<ChecklistAnswer[]>(fresh),[review,setReview]=useState<Review|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){setBusy(true);setContext(null);setReview(null);setError("");setAnswers(fresh());setCriticality("unclassified");setReason("");try{
  const r=await fetch("/api/automation/asset-checklist-context?"+new URLSearchParams({assetId,orderId:orderId.trim()}),{cache:"no-store"}),b=await r.json();
  if(!r.ok||b.context?.assetId!==assetId||b.context?.orderId!==orderId.trim()||b.context?.persisted!==false||!validContextHash(b.context?.contextHash))throw Error(b.error||"Contexto não confirmado.");
  setContext(b.context);
 }catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}}
 function change(id:string,patch:Partial<ChecklistAnswer>){setAnswers(rows=>rows.map(a=>a.id===id?{...a,...patch}:a));setReview(null);setError("");}
 function validate(){setReview(null);setError("");try{if(!context)throw Error("Confirme o vínculo.");setReview(reviewChecklist(context,criticality,reason,answers));}catch(e){setError(e instanceof Error?e.message:"Revisão inválida.");}}
 function download(){if(!review)return;const url=URL.createObjectURL(new Blob([JSON.stringify(review,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="proar-checklist-v1.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div><h3>Checklist de conferência — versão 1</h3><p>Rascunho de revisão administrativa para OS vinculada ao equipamento. Não é procedimento técnico, liberação operacional ou autorização de intervenção. A criticidade é proposta pelo gestor e exige validação do responsável técnico. Não será gravada no cadastro.</p><label>Identificador da OS<input maxLength={200} value={orderId} disabled={busy} onChange={e=>{setOrderId(e.target.value);setContext(null);setReview(null);setError("");}}/></label><button type="button" disabled={busy||!orderId.trim()} onClick={()=>void load()}>Validar vínculo do equipamento</button>
 {context&&<><p>{context.assetName} • OS {context.orderId} • {context.orderStatus}</p><label>Criticidade proposta<select value={criticality} onChange={e=>{setCriticality(e.target.value as Criticality);setReview(null);}}>{criticalities.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></label><label>Justificativa da proposta<textarea maxLength={2000} value={reason} onChange={e=>{setReason(e.target.value);setReview(null);}}/></label>
 {checklistItems.map((i,j)=><article className={styles.run} key={i.id}><div><b>{i.label}</b><label>Situação<select value={answers[j].status} onChange={e=>change(i.id,{status:e.target.value as ChecklistAnswer["status"]})}><option value="pending">Pendente</option><option value="ok">Conferido</option><option value="issue">Não conformidade</option>{!i.required&&<option value="na">Não aplicável</option>}</select></label><label>Observações / referência da evidência<textarea maxLength={2000} value={answers[j].note} onChange={e=>change(i.id,{note:e.target.value})}/></label></div></article>)}
 <button type="button" onClick={validate}>Conferir rascunho</button></>}
 {error&&<p role="alert">{error}</p>}{review&&<div role="status"><p>{review.pending} itens pendentes • {review.issues} não conformidades • {review.complete?"Respostas preenchidas":"Revisão incompleta"}.</p><p>Encaminhar ao supervisor. A conclusão deste formulário nunca encerra a OS nem autoriza operação de ativo crítico.</p><button type="button" onClick={download}>Exportar rascunho JSON</button><small>Arquivo contém identificadores e observações. Guarde em local restrito. Não há sincronização automática.</small>{context&&<ChecklistSubmission context={context} review={review}/>}</div>}</div>;
}
