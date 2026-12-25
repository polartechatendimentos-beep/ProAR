"use client";

import {useEffect,useId,useRef,useState} from "react";
import Link from "next/link";
import {Bell,Mail,MessageSquare,CalendarClock,ClipboardList,Settings2} from "lucide-react";
import {InboxPushSettings} from "@/app/atendimento/InboxPushSettings";
import {observeInbox,type AlertCursor,type InboxSignal} from "@/lib/operational-alerts";
import {countAgendaNotices,type AgendaOrderNotice,type OrderAlertCategory} from "@/lib/agenda-order-notices";
import {observeMailNoticeBoxes,type MailNoticeBox} from "@/lib/global-message-alerts";
import styles from "./global-message-alerts.module.css";

type Channel="whatsapp"|"email";
type ChannelState={count:number;status:"starting"|"ready"|"unavailable"|"disconnected"};
const empty:ChannelState={count:0,status:"starting"};
const routes={whatsapp:"/api/atendimento?avisos=1",email:"/api/atendimento/webmail?avisos=1"};
const period={whatsapp:30_000,email:60_000};

type PendingNotice={id:string;title:string;detail:string;module:string;tone:"blue"|"amber"|"red";recordId?:string};
export function GlobalMessageAlerts({companyId,online,messageAccess=true,pendingItems=[],agendaRows=[],agendaAllowed=false,agendaReady=false,onPendingSelect}:{companyId:string;online:boolean;messageAccess?:boolean;pendingItems?:PendingNotice[];agendaRows?:AgendaOrderNotice[];agendaAllowed?:boolean;agendaReady?:boolean;onPendingSelect?:(item:PendingNotice)=>void}) {
 const [counts,setCounts]=useState<Record<Channel,ChannelState>>({whatsapp:empty,email:empty});
 const [open,setOpen]=useState(false);
 const [filter,setFilter]=useState<"all"|OrderAlertCategory|"pending">("all");
 const root=useRef<HTMLDivElement>(null);
 const [flash,setFlash]=useState<{channel:Channel;count:number}|null>(null);
 const wa=useRef<AlertCursor|undefined>(undefined);
 const mail=useRef(new Map<string,AlertCursor>());
 const starting=useRef<number|undefined>(undefined);
 const button=useRef<HTMLButtonElement>(null);
 const id=useId();
 useEffect(()=>{
  if(!online||!companyId||!messageAccess)return;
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
 },[companyId,online,messageAccess]);
 useEffect(()=>{if(!flash)return;const timeout=window.setTimeout(()=>setFlash(null),6500);return()=>window.clearTimeout(timeout);},[flash]);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);};
  document.addEventListener("pointerdown",outside);return ()=>document.removeEventListener("pointerdown",outside);
 },[open]);
 const messageTotal=messageAccess?counts.whatsapp.count+counts.email.count:0;
 const agenda=agendaAllowed&&agendaReady?agendaRows:[];
 const agendaCounts=countAgendaNotices(agenda);
 const pending=pendingItems.filter(item=>!item.id.startsWith("visit-reminder:"));
 const total=messageTotal+agendaCounts.unique+pending.length;
 const visibleAgenda=filter==="pending"?[]:agenda.filter(row=>filter==="all"||row.categories.includes(filter));
 const agendaNotices:PendingNotice[]=visibleAgenda.map(row=>{
  const category=row.categories.includes("overdue")?"overdue":filter==="today"?"today":row.categories.includes("upcoming")?"upcoming":"today";
  const label=category==="overdue"?"Horário vencido":category==="upcoming"?"Próxima OS":"OS de hoje";
  return {id:"agenda-notice:"+row.id,module:"Ordens de serviço",recordId:row.id,tone:category==="overdue"?"red":category==="upcoming"?"amber":"blue",title:row.client+" • "+row.id,detail:[label,row.date.split("-").reverse().join("/"),row.time||"Sem horário",row.service].filter(Boolean).join(" • ")};
 });
 const notices=filter==="all"?[...agendaNotices,...pending]:filter==="pending"?pending:agendaNotices;
 const [limit,setLimit]=useState(12);
 const selectFilter=(value:typeof filter)=>{setFilter(value);setLimit(12);};
 const channelText=(channel:Channel)=>{
  const item=counts[channel];
  if(!online)return "Sem conexão";
  if(item.status==="starting")return "Verificando…";
  if(item.status==="unavailable")return item.count?`${item.count} novo(s) · verificação incompleta`:"Verificação indisponível";
  if(item.status==="disconnected")return "Nenhuma caixa conectada";
  return item.count?`${item.count} novo(s)`:"Nenhum aviso novo";
 };
 return <div ref={root} className={styles.anchor} onKeyDown={event=>{if(event.key==="Escape"&&open){setOpen(false);button.current?.focus();}}}>
  <button ref={button} type="button" className={`header-tool-button ${styles.trigger}`} aria-label={`Notificações${total?`: ${total} aviso(s)`:""}`} title="Central de notificações" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(value=>!value)}><Bell size={16} aria-hidden="true"/>{total>0&&<b>{total>99?"99+":total}</b>}</button>
  <span className={styles.srOnly} role="status">{total>0?`${messageTotal} novas mensagens, ${agendaCounts.unique} OS na agenda e ${pending.length} pendências.`:""}</span>
  {messageAccess&&flash&&!open&&<button type="button" className={styles.flash} onClick={()=>{setOpen(true);setFlash(null);}}>{flash.channel==="email"?<Mail size={15} aria-hidden="true"/>:<MessageSquare size={15} aria-hidden="true"/>}{flash.channel==="email"?(flash.count===1?"Novo e-mail":`${flash.count} novos e-mails`):(flash.count===1?"Nova mensagem no WhatsApp":`${flash.count} novas no WhatsApp`)}</button>}
  {open&&<section id={id} className={styles.panel} aria-label="Central de notificações"><strong>Notificações</strong>
   {messageAccess&&<><Link href="/atendimento?canal=whatsapp" data-channel="whatsapp"><MessageSquare size={16} aria-hidden="true"/><span><b>WhatsApp</b><small>{channelText("whatsapp")}</small></span></Link>
   <Link href="/atendimento?canal=email" data-channel="email"><Mail size={16} aria-hidden="true"/><span><b>E-mail</b><small>{channelText("email")}</small></span></Link></>}
   <div className={styles.noticeFilters} role="group" aria-label="Filtrar próximas ações">
    <button type="button" aria-pressed={filter==="all"} onClick={()=>selectFilter("all")}>Todas · {agendaCounts.unique+pending.length}</button>
    {agendaAllowed&&<><button data-channel="today" type="button" aria-pressed={filter==="today"} onClick={()=>selectFilter("today")}>Hoje · {agendaReady?agendaCounts.today:"—"}</button>
    <button data-channel="agenda" type="button" aria-pressed={filter==="upcoming"} onClick={()=>selectFilter("upcoming")}><CalendarClock size={15}/> Próximas · {agendaReady?agendaCounts.upcoming:"—"}</button>
    <button data-channel="overdue" type="button" aria-pressed={filter==="overdue"} onClick={()=>selectFilter("overdue")}>Atrasadas · {agendaReady?agendaCounts.overdue:"—"}</button></>}
    <button data-channel="pending" type="button" aria-pressed={filter==="pending"} onClick={()=>selectFilter("pending")}><ClipboardList size={15}/> Pendências · {pending.length}</button>
   </div>
   {agendaAllowed&&!agendaReady&&filter!=="pending"&&<small role="status">Agenda ainda não sincronizada. Não é possível confirmar as OS do dia ou em atraso.</small>}
   <div className={styles.noticeList}>{notices.slice(0,limit).map(item=><button type="button" key={item.id} data-tone={item.tone} onClick={()=>{onPendingSelect?.(item);setOpen(false);}}><b>{item.title}</b><small>{item.detail}</small></button>)}</div>
   {notices.length>limit&&<button type="button" onClick={()=>setLimit(value=>value+12)}>Mostrar mais ({limit} de {notices.length})</button>}
   {!notices.length&&(filter==="all"||filter==="pending"||agendaReady)&&<small>Nenhuma ação nesta categoria.</small>}
   {agendaAllowed&&agendaReady&&<small>Hoje e próximas podem conter a mesma OS; em Todas cada agendamento aparece uma vez. Horário vencido significa visita sem check-in e sem encerramento.</small>}
   {messageTotal>0&&<button type="button" onClick={()=>setCounts(current=>({whatsapp:{...current.whatsapp,count:0},email:{...current.email,count:0}}))}>Limpar avisos de mensagens</button>}
   <small>Os indicadores internos de mensagens são atualizados com o ProAR aberto e visível. Para avisos do celular com a tela fechada, configure abaixo.</small>
   {messageAccess&&<details className={styles.pushSettings}><summary><Settings2 size={16}/> Notificações em segundo plano</summary><InboxPushSettings companyId={companyId}/></details>}
  </section>}
 </div>;
}
