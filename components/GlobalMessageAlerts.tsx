"use client";

import {useEffect,useId,useRef,useState} from "react";
import Link from "next/link";
import {Bell,Mail,MessageSquare} from "lucide-react";
import {observeInbox,type AlertCursor,type InboxSignal} from "@/lib/operational-alerts";
import {observeMailNoticeBoxes,type MailNoticeBox} from "@/lib/global-message-alerts";
import styles from "./global-message-alerts.module.css";

type Channel="whatsapp"|"email";
type ChannelState={count:number;status:"starting"|"ready"|"unavailable"|"disconnected"};
const empty:ChannelState={count:0,status:"starting"};
const routes={whatsapp:"/api/atendimento?avisos=1",email:"/api/atendimento/webmail?avisos=1"};
const period={whatsapp:30_000,email:60_000};

export function GlobalMessageAlerts({companyId,online}:{companyId:string;online:boolean}) {
 const [counts,setCounts]=useState<Record<Channel,ChannelState>>({whatsapp:empty,email:empty});
 const [open,setOpen]=useState(false);
 const [flash,setFlash]=useState<{channel:Channel;count:number}|null>(null);
 const wa=useRef<AlertCursor|undefined>(undefined);
 const mail=useRef(new Map<string,AlertCursor>());
 const starting=useRef<number|undefined>(undefined);
 const button=useRef<HTMLButtonElement>(null);
 const id=useId();
 useEffect(()=>{
  if(!online||!companyId)return;
  const lifetime=new AbortController();
  const active=new Set<Channel>();
  const last:{whatsapp:number;email:number}={whatsapp:0,email:0};
  const update=(channel:Channel,status:ChannelState["status"],added=0)=>{
   setCounts(prev=>({...prev,[channel]:{count:Math.min(prev[channel].count+added,999),status}}));
   if(added>0)setFlash({channel,count:added});
  };
  async function refresh(channel:Channel){
   if(document.visibilityState!=="visible"||active.has(channel)||Date.now()-last[channel]<period[channel]-100)return;
   last[channel]=Date.now();active.add(channel);
   try{
    const response=await fetch(routes[channel],{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:AbortSignal.any([lifetime.signal,AbortSignal.timeout(22_000)])});
    if(lifetime.signal.aborted)return;
    if(response.status===401||response.status===403){
     if(channel==="whatsapp"){wa.current=undefined;starting.current=undefined;}else mail.current.clear();
     setCounts(prev=>({...prev,[channel]:{count:0,status:"unavailable"}}));
     setFlash(prev=>prev?.channel===channel?null:prev);
     return;
    }
    if(!response.ok)throw new Error("Consulta indisponível");
    const result=await response.json();
    if(lifetime.signal.aborted)return;
    if(channel==="whatsapp"){
     if(!Array.isArray(result.signals)||!Number.isFinite(result.checkedAt))throw new Error("Consulta indisponível");
     if(starting.current===undefined)starting.current=result.checkedAt-2000;
     const next=observeInbox(result.signals as InboxSignal[],wa.current,starting.current);
     wa.current=next.cursor;update(channel,"ready",next.added.length);
    }else{
     if(!Array.isArray(result.boxes)||!Number.isInteger(result.connected)||!Number.isInteger(result.unavailable))throw new Error("Consulta indisponível");
     const next=observeMailNoticeBoxes(result.boxes as MailNoticeBox[],mail.current);
     mail.current=next.cursors;
     update(channel,result.connected===0?"disconnected":result.unavailable>0?"unavailable":"ready",next.added);
    }
   }catch{if(!lifetime.signal.aborted)update(channel,"unavailable");}
   finally{active.delete(channel);}
  }
  const refreshVisible=()=>{void refresh("whatsapp");void refresh("email");};
  refreshVisible();const timer=window.setInterval(refreshVisible,10_000);
  document.addEventListener("visibilitychange",refreshVisible);
  return ()=>{lifetime.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",refreshVisible);};
 },[companyId,online]);
 useEffect(()=>{if(!flash)return;const timeout=window.setTimeout(()=>setFlash(null),6500);return()=>window.clearTimeout(timeout);},[flash]);
 const total=counts.whatsapp.count+counts.email.count;
 const channelText=(channel:Channel)=>{
  const item=counts[channel];
  if(!online)return "Sem conexão";
  if(item.status==="starting")return "Verificando…";
  if(item.status==="unavailable")return item.count?`${item.count} novo(s) · verificação incompleta`:"Verificação indisponível";
  if(item.status==="disconnected")return "Nenhuma caixa conectada";
  return item.count?`${item.count} novo(s)`:"Nenhum aviso novo";
 };
 return <div className={styles.anchor} onKeyDown={event=>{if(event.key==="Escape"&&open){setOpen(false);button.current?.focus();}}}>
  <button ref={button} type="button" className={`header-tool-button ${styles.trigger}`} aria-label={`Mensagens recebidas${total?`: ${total} novo(s) aviso(s)`:""}`} title="Avisos de WhatsApp e e-mail" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(value=>!value)}><Bell size={16} aria-hidden="true"/>{total>0&&<b>{total>99?"99+":total}</b>}</button>
  <span className={styles.srOnly} role="status">{total>0?`WhatsApp: ${counts.whatsapp.count}. E-mail: ${counts.email.count}. Novos avisos no ProAR.`:""}</span>
  {flash&&!open&&<button type="button" className={styles.flash} onClick={()=>{setOpen(true);setFlash(null);}}>{flash.channel==="email"?<Mail size={15} aria-hidden="true"/>:<MessageSquare size={15} aria-hidden="true"/>}{flash.channel==="email"?(flash.count===1?"Novo e-mail":`${flash.count} novos e-mails`):(flash.count===1?"Nova mensagem no WhatsApp":`${flash.count} novas no WhatsApp`)}</button>}
  {open&&<section id={id} className={styles.panel} aria-label="Notificações de mensagens"><strong>Mensagens recebidas</strong>
   <Link href="/atendimento?canal=whatsapp" data-channel="whatsapp"><MessageSquare size={16} aria-hidden="true"/><span><b>WhatsApp</b><small>{channelText("whatsapp")}</small></span></Link>
   <Link href="/atendimento?canal=email" data-channel="email"><Mail size={16} aria-hidden="true"/><span><b>E-mail</b><small>{channelText("email")}</small></span></Link>
   {total>0&&<button type="button" onClick={()=>setCounts(current=>({whatsapp:{...current.whatsapp,count:0},email:{...current.email,count:0}}))}>Limpar avisos</button>}
   <small>Verificação com o ProAR aberto e visível.</small>
  </section>}
 </div>;
}
