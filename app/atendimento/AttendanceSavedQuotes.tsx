"use client";
import {useEffect,useRef,useState} from "react";
import {quoteContextDraft,type SavedQuoteContext} from "@/lib/proar-attendance-saved-quotes";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceSavedQuotes({companyId,channel,accountNumber,phone,eventId,canDraft,onDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;canDraft:boolean;onDraft:(message:string)=>void}){
 const [context,setContext]=useState<SavedQuoteContext|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[selected,setSelected]=useState(""),[identity,setIdentity]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function lookup(){
  pending.current?.abort();const controller=new AbortController();pending.current=controller;setBusy(true);setContext(null);setSelected("");setIdentity(false);setError("");
  try{
   const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId});
   const response=await fetch("/api/atendimento/ia-catalog/budgets?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}),data=await response.json();
   if(controller.signal.aborted||pending.current!==controller)return;
   if(!response.ok)throw Error(data.error||"Consulta indisponível.");
   if(data.eventId!==eventId||data.accountNumber!==accountNumber)throw Error("Conversa mudou. Consulte novamente.");
   setContext(data.context);
  }catch(e){if(!controller.signal.aborted&&pending.current===controller)setError(e instanceof Error?e.message:"Não foi possível consultar.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 const row=context?.rows.find(r=>r.id===selected),draft=context?quoteContextDraft(context,selected,identity):null;
 return <details className={styles.welcome}><summary>Orçamentos já cadastrados</summary>
 <button type="button" className={styles.trainingSecondary} onClick={()=>void lookup()} disabled={busy}>{busy?"Consultando…":"Consultar orçamentos vinculados"}</button>
 {error&&<p role="alert">{error}</p>}{context&&<><p role="status">{context.status==="found"?context.count+" proposta(s) com vínculo confirmado.":context.notice}</p>{context.status==="found"&&context.rows.length>0&&<>
 <label className={styles.trainingField}>Orçamento<select value={selected} onChange={e=>{setSelected(e.target.value);setIdentity(false);}}><option value="">Selecione</option>{context.rows.map(r=><option key={r.id} value={r.id}>{r.id} · {r.status}{r.expired?" · Vencido":""}</option>)}</select></label>
 {row&&<article><strong>{row.id} • {row.status}</strong><p>{row.unit||"Unidade a confirmar"} • {row.totalCents===null?"Total a conferir":(row.totalCents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>{row.validUntil&&<p>Válido até {row.validUntil.split("-").reverse().join("/")}{row.expired?" (vencido)":""}</p>}
 <a target="_blank" rel="noreferrer" href={"/?tab=orcamento&registro="+encodeURIComponent(row.id)}>Abrir orçamento no ERP</a>
 {canDraft&&row.status!=="Em elaboração"&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={identity} onChange={e=>setIdentity(e.target.checked)}/> Confirmei o cliente e a unidade destinatária.</label><button type="button" disabled={!draft} className={styles.trainingSecondary} onClick={()=>{const fresh=context&&quoteContextDraft(context,selected,identity);if(fresh)onDraft(fresh);else{setError("Consulta expirada. Confira novamente.");setIdentity(false);}}}>Inserir status no rascunho</button></>}
 </article>}
 </>}<small>{context.notice}</small></>}
 </details>;
}
