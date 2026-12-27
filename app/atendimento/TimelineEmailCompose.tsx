"use client";
import {useEffect,useRef,useState} from "react";
import type {MailPreview} from "@/lib/chatdesk-inbox";
import {webmailResponseTemplates} from "@/lib/webmail-sales";
import styles from "./workspace.module.css";

export function TimelineEmailCompose({companyId,phone,channel,accountNumber,eventId,item,canWrite,active,onOpen}:{companyId:string;phone:string;channel:string;accountNumber?:string;eventId?:string;active:boolean;item:MailPreview|null;canWrite:boolean;onOpen?:(item:MailPreview)=>void}) {
 const [value,setValue]=useState("");
 const [recipient,setRecipient]=useState("");
 const [status,setStatus]=useState("");
 const [sending,setSending]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const lock=useRef(false);
 const account=item?.accountId,uid=item?.uid,validity=item?.validity;
 useEffect(()=>{
  if(!active||!account||!uid||!validity||!accountNumber||!eventId||item?.folder==="sent")return;
  const controller=new AbortController();
  const params=new URLSearchParams({account,uid:String(uid),validity,timelinePhone:phone,timelineChannel:channel,timelineAccountNumber:accountNumber,timelineEventId:eventId});
  fetch("/api/atendimento/webmail?"+params,{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}})
   .then(async r=>{const d=await r.json();if(!r.ok||typeof d.recipient!=="string"||!d.recipient)throw Error();return d.recipient as string;})
   .then(address=>{if(!controller.signal.aborted)setRecipient(address);}).catch(()=>{if(!controller.signal.aborted)setStatus("Não consegui confirmar o destinatário. Abra este e-mail para conferir.");});
  return()=>controller.abort();
 },[companyId,active,account,uid,validity,phone,channel,accountNumber,eventId,item?.folder]);
 async function send(){
  if(lock.current||!active||!canWrite||!item||!recipient||!value.trim()||uncertain)return;
  lock.current=true;setSending(true);setStatus("");
  try {
   const r=await fetch("/api/atendimento/webmail",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action:"reply",timelinePhone:phone,timelineChannel:channel,timelineAccountNumber:accountNumber,timelineEventId:eventId,account:item.accountId,uid:item.uid,validity:item.validity,text:value})});
   const d=await r.json();if(!r.ok||d.sent!==true)throw Error();
   setValue("");setStatus("Resposta enviada no e-mail.");
  }catch{setUncertain(true);setStatus("O envio não foi confirmado. Confira na caixa de e-mail antes de tentar novamente.");}
  finally{lock.current=false;setSending(false);}
 }
 if(!item||item.folder==="sent")return <section className={styles.timelineEmailCompose} aria-label="Responder por e-mail"><p>Não há e-mail vinculado selecionado para responder. Abra a caixa de e-mail para consultar outros contatos.</p></section>;
 return <section className={styles.timelineEmailCompose} aria-label="Responder por e-mail">
  <div><strong>{item.subject}</strong><small>De {item.address} · Para {recipient||"confirmando destinatário…"}</small></div>
  <label>Modelo rápido<select aria-label="Modelo rápido de e-mail" value="" disabled={!canWrite||sending||uncertain} onChange={e=>{const item=webmailResponseTemplates.find(t=>t.id===e.target.value);if(item)setValue(item.text);}}><option value="">Escolher modelo</option>{webmailResponseTemplates.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
  <textarea aria-label="Resposta por e-mail" value={value} maxLength={20000} onChange={e=>setValue(e.target.value)} placeholder="Escreva sua resposta por e-mail" disabled={!canWrite||sending||uncertain}/>
  <div className={styles.timelineEmailActions}>{onOpen&&<button type="button" disabled={sending} onClick={()=>onOpen(item)}>Abrir e-mail original</button>}<button type="button" disabled={!canWrite||!recipient||!value.trim()||sending||uncertain} onClick={()=>void send()}>{sending?"Enviando…":"Enviar por e-mail"}</button></div>
  {status&&<small role="status">{status}</small>}
 </section>;
}
