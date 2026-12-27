"use client";
import {useEffect,useState} from "react";
import type {MailPreview} from "@/lib/chatdesk-inbox";
import {timelineMailKey} from "@/lib/chatdesk-timeline";
import {TimelineEmailCompose} from "./TimelineEmailCompose";
import styles from "./workspace.module.css";
export function LinkedEmailHistory({companyId,phone,channel,accountNumber,eventId,canWrite}:{companyId:string;phone:string;channel:string;accountNumber?:string;eventId?:string;canWrite:boolean}){
 const [open,setOpen]=useState(false),[items,setItems]=useState<MailPreview[]>([]),[status,setStatus]=useState(""),[selected,setSelected]=useState("");
 useEffect(()=>{
  if(!open||!accountNumber||!eventId)return;
  const controller=new AbortController();
  const q=new URLSearchParams({timelinePhone:phone,timelineChannel:channel,timelineAccountNumber:accountNumber,timelineEventId:eventId});
  fetch("/api/atendimento/webmail?"+q,{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}}).then(async r=>{const data=await r.json();if(!r.ok||!Array.isArray(data.items))throw Error();return data;}).then(data=>{if(!controller.signal.aborted){setItems(data.items);setStatus(data.status);}}).catch(()=>{if(!controller.signal.aborted){setItems([]);setStatus("unavailable");}});
  return()=>controller.abort();
 },[open,companyId,phone,channel,accountNumber,eventId]);
 const reply=items.find(i=>i.folder!=="sent"&&timelineMailKey(i)===selected)||null;
 return <details className={styles.timelineEmailPane} onToggle={ev=>{setItems([]);setSelected("");setStatus("");setOpen(ev.currentTarget.open);}}><summary>E-mails vinculados</summary>
  {!accountNumber||!eventId?<p>Não há origem comprovada desta conversa.</p>:<><small>Somente correspondências do cadastro confirmado nas caixas autorizadas.</small>
  {status==="partial"&&<p>Histórico parcial: algumas mensagens ou caixas ficaram fora da consulta.</p>}{status==="unavailable"&&<p>Não foi possível consultar o vínculo agora.</p>}{status==="no_mailbox"&&<p>Nenhuma caixa de e-mail conectada.</p>}{status==="no_verified_link"&&<p>Não há cadastro ativo com e-mail exclusivo confirmado.</p>}{status==="ready"&&!items.length&&<p>Nenhum e-mail vinculado localizado.</p>}
  {open&&items.map(i=><article className={styles.timelineMailCard} key={timelineMailKey(i)}><small>{i.folder==="sent"?"E-mail enviado":"E-mail recebido"} · {i.date&&new Date(i.date).toLocaleString("pt-BR")}</small><strong>{i.subject}</strong><span>{i.sender} · {i.address}</span>{i.folder!=="sent"&&<button type="button" disabled={!canWrite} onClick={()=>setSelected(timelineMailKey(i))}>Responder e-mail</button>}</article>)}
  {open&&reply&&<TimelineEmailCompose key={selected} companyId={companyId} phone={phone} channel={channel} accountNumber={accountNumber} eventId={eventId} item={reply} canWrite={canWrite} active={open}/>}</>}
 </details>;
}
