"use client";
import {useEffect,useRef,useState} from "react";
import {financeResponseDraft,type AttendanceFinanceContext} from "@/lib/proar-attendance-finance";
import {AttendanceFinancialDocument} from "./AttendanceFinancialDocument";
import styles from "@/components/ChatGPTAssistant.module.css";
const labels={open:"Em aberto",partial:"Recebida parcialmente",settled:"Baixa sem conciliação comprovada",reconciled:"Recebida e conciliada",cancelled:"Cancelada",review:"Revisar financeiro"};
const money=(v:number|null)=>v===null?"A conferir":(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function AttendanceFinanceLookup({companyId,channel,accountNumber,phone,eventId,canDraft,onDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;canDraft:boolean;onDraft:(value:string)=>void}){
 const [context,setContext]=useState<AttendanceFinanceContext|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[selected,setSelected]=useState(""),[identity,setIdentity]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function lookup(){
  pending.current?.abort();const controller=new AbortController();pending.current=controller;setBusy(true);setContext(null);setSelected("");setIdentity(false);setError("");
  try{const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId}),response=await fetch("/api/atendimento/ia-financeiro?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}),data=await response.json();
   if(controller.signal.aborted||pending.current!==controller)return;
   if(!response.ok||data.eventId!==eventId||data.accountNumber!==accountNumber)throw Error(data.error||"Conversa mudou.");
   setContext(data.context);
  }catch(e){if(!controller.signal.aborted&&pending.current===controller)setError(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 const kind=selected.startsWith("fiscal:")?"fiscal":"title",id=selected.slice(selected.indexOf(":")+1),title=context?.titles.find(r=>r.id===id&&kind==="title"),draft=context&&selected?financeResponseDraft(context,id,kind,identity):null;
 return <details className={styles.welcome}><summary>Financeiro • títulos e NFS-e</summary><button type="button" disabled={busy} onClick={()=>void lookup()}>{busy?"Consultando…":"Consultar registros vinculados"}</button>{error&&<p role="alert">{error}</p>}{context&&<><small>{context.notice}</small>{context.titles.length+context.fiscal.length===0?<p>Nenhum registro confirmado no escopo consultado.</p>:<><label className={styles.trainingField}>Selecione o registro<select value={selected} onChange={e=>{setSelected(e.target.value);setIdentity(false);}}><option value="">Selecione</option>{context.titles.map(r=><option key={"title:"+r.id} value={"title:"+r.id}>{r.id} • {labels[r.state]}{r.overdue?" • Vencido":""}</option>)}{context.fiscal.map(r=><option key={"fiscal:"+r.id} value={"fiscal:"+r.id}>NFS-e • {r.id} • {r.state==="issued"?"Emitida":"Revisar"}</option>)}</select></label>{title&&<article><strong>{labels[title.state]}</strong><p>Valor nominal: {money(title.amountCents)} · Saldo: {money(title.balanceCents)}</p>{title.dueDate&&<small>Vencimento {title.dueDate.split("-").reverse().join("/")}</small>}<a href="/?tab=financeiro" target="_blank" rel="noopener noreferrer">Abrir Financeiro para conferir segunda via</a></article>}{kind==="fiscal"&&selected&&<a href={"/?tab=os&registro="+encodeURIComponent(id)} target="_blank" rel="noopener noreferrer">Abrir OS para conferir NFS-e</a>}{selected&&canDraft&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={identity} onChange={e=>setIdentity(e.target.checked)}/> Confirmei a titularidade e o destinatário autorizado.</label><button type="button" disabled={!draft} onClick={()=>{const fresh=context&&financeResponseDraft(context,id,kind,identity);if(fresh)onDraft(fresh);else{setError("Consulta expirada. Atualize os registros.");setIdentity(false);}}}>Inserir retorno no rascunho</button><AttendanceFinancialDocument key={JSON.stringify([companyId,channel,accountNumber,phone,eventId,id,kind,identity])} companyId={companyId} channel={channel} accountNumber={accountNumber} phone={phone} eventId={eventId} recordId={id} fiscal={kind==="fiscal"} identity={identity} canDraft={canDraft}/></>}</>}</>}</details>;
}
