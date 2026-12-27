"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {type AttendanceSystemContext} from "@/lib/proar-attendance-system-context";
import {executionDraft,executionStatus} from "@/lib/proar-attendance-execution";
import {AttendanceOrderDocument} from "./AttendanceOrderDocument";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceSystemLookup({companyId,channel,accountNumber,phone,eventId,canDraft,onDraft,onActions}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;canDraft:boolean;onDraft:(value:string)=>void;onActions?:()=>void}){
 const [saving,setSaving]=useState(false),[noteFeedback,setNoteFeedback]=useState("");
 const [context,setContext]=useState<(AttendanceSystemContext&{reportNote?:string|null})|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0),[selected,setSelected]=useState(""),[identity,setIdentity]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId});
  setContext(null);setError("");setSelected("");setIdentity(false);setNoteFeedback("");
  void fetch("/api/atendimento/ia-context?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.error||"Consulta indisponível.");if(!controller.signal.aborted){setContext(result);if(result.linkedOrderId)setSelected(result.linkedOrderId);}}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Consulta indisponível.");});
  return()=>controller.abort();
 },[companyId,channel,accountNumber,phone,eventId,retry]);
 const draft=context?executionDraft(context,selected,identity):null;
 const recordNote=async()=>{
  if(!context?.reportNote||!identity||!selected||saving)return;
  setSaving(true);setNoteFeedback("");
  try{const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId});
   const response=await fetch("/api/atendimento/ia-context?"+params,{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({orderId:selected,expectedText:context.reportNote,confirmed:true})});
   const result=await response.json();if(!response.ok||result.saved!==true)throw Error(result.error||"Salvamento não confirmado.");
   setNoteFeedback(result.replay?"Relato já registrado nesta OS.":"Nota interna salva com sucesso.");setContext(old=>old?{...old,reportNote:null}:old);
  }catch(error){setNoteFeedback(error instanceof Error?error.message:"Salvamento não confirmado.");}finally{setSaving(false);}
 };
 return <div className={styles.copilotBody}><strong>Consulta ao ProAR • cliente e OS</strong>{error?<><p role="alert">{error}</p><button type="button" onClick={()=>setRetry(x=>x+1)}>Tentar novamente</button></>:!context?<p role="status">Consultando cadastro e ordens de serviço…</p>:<>
  {context.customer&&<p><b>{context.customer.name}</b> · {context.customer.id}</p>}
  {context.status==="found"&&<><p>{context.count} OS vinculada(s) • {context.openCount} em aberto • {context.lateCount} atrasada(s) • {context.equipmentCount} equipamentos</p>{context.orders.length>0?<><label className={styles.trainingField}>Selecione a OS para conferir<select value={selected} onChange={e=>{setSelected(e.target.value);setIdentity(false);}}><option value="">Selecione</option>{context.orders.map(o=><option key={o.id} value={o.id}>{[o.id,o.status,o.service].filter(Boolean).join(" • ")}</option>)}</select></label>{context.orders.filter(o=>o.id===selected).map(o=><article key={o.id} className={styles.welcome}><strong>{o.id} • {o.status}</strong><small>{[o.service,o.unit,o.date,o.time].filter(Boolean).join(" • ")}</small><small>{executionStatus(o)?.detail||"Status personalizado: confira a situação no ERP antes de responder."}</small><Link href={"/?tab=os&registro="+encodeURIComponent(o.id)} target="_blank" rel="noopener noreferrer">Abrir OS, relatório e histórico de retorno/garantia</Link></article>)}{selected&&canDraft&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={identity} onChange={e=>setIdentity(e.target.checked)}/> Confirmei a identidade e unidade do solicitante.</label><button type="button" disabled={!draft} onClick={()=>{const fresh=context&&executionDraft(context,selected,identity);if(fresh)onDraft(fresh);else{setIdentity(false);setRetry(x=>x+1);}}}>Inserir status da OS no rascunho</button><AttendanceOrderDocument key={JSON.stringify([companyId,channel,accountNumber,phone,eventId,selected,identity])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={phone} eventId={eventId} orderId={selected} identity={identity} canDraft={canDraft}/>{context.reportNote&&<details><summary>Registrar novo relato na OS</summary><blockquote>{context.reportNote}</blockquote><small>Apenas nota interna, sem alterar status ou enviar mensagem. Confira o cliente e a OS antes de gravar.</small><button type="button" disabled={!identity||saving} onClick={()=>void recordNote()}>{saving?"Registrando…":"Registrar relato revisado"}</button></details>}{noteFeedback&&<p role="status">{noteFeedback}</p>}</>}</>:<p>Nenhuma OS com vínculo explícito disponível. Confira outros registros antes de abrir outra.</p>}</>}
  <small>{context.notice}</small><button type="button" onClick={()=>setRetry(x=>x+1)}>Atualizar consulta da OS</button>
  {onActions&&<button type="button" onClick={onActions}>Abrir ações de cadastro e agenda</button>}
 </>}</div>;
}
