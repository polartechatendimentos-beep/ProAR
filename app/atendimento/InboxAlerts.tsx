"use client";
import {useEffect,useRef,useState} from "react";
import {Bell,Mail,MessageSquare} from "lucide-react";
import {observeInbox,type InboxSignal,type AlertCursor} from "@/lib/operational-alerts";
import {latestChatInbound} from "@/lib/chatdesk-next-action";
import type {ChatConversation} from "@/lib/chatdesk-local";
import type {MailInbox,MailPreview} from "@/lib/chatdesk-inbox";
import {InboxPushSettings} from "./InboxPushSettings";
import styles from "./inbox-alerts.module.css";

type Entry={channel:"whatsapp"|"email";key:string;target:string};
export function InboxAlerts({companyId,chats,inbox,onOpenChat,onOpenMail,onOpenBox}:{companyId:string;chats:ChatConversation[];inbox:MailInbox;onOpenChat:(phone:string)=>void;onOpenMail:(message:MailPreview)=>void;onOpenBox:()=>void}) {
  const mail=inbox.items;
  const [alerts,setAlerts]=useState<Entry[]>([]);
  const [open,setOpen]=useState(false);
  const wa=useRef<AlertCursor|undefined>(undefined);
  const initialClock=useRef(0);
  const mailboxes=useRef(new Map<string,AlertCursor>());
  useEffect(()=>{
    const signals=chats.flatMap(chat=>{
      const message=latestChatInbound(chat);
      return message?.direction==="in"&&message.id?[{key:JSON.stringify([chat.phone,message.id]),target:chat.phone,value:Date.parse(message.at)}]:[];
    });
    if(!wa.current) initialClock.current=Date.now();
    const next=observeInbox(signals,wa.current,initialClock.current);
    wa.current=next.cursor;
    if(next.added.length) setAlerts(previous=>[...next.added.map(row=>({channel:"whatsapp" as const,key:row.key,target:row.target})),...previous].slice(0,40));
  },[chats]);
  useEffect(()=>{
    const byMailbox=new Map<string,InboxSignal[]>();
    for(const message of mail) {
      const box=JSON.stringify([message.accountId,message.validity]);
      const key=JSON.stringify([message.accountId,message.validity,message.uid]);
      const signals=byMailbox.get(box)??[];
      signals.push({key,target:key,value:message.uid});
      byMailbox.set(box,signals);
    }
    for(const {id,marker} of inbox.markers??[]) {
      const match=marker?.match(/^(\d+):(\d+)$/);
      if(!match)continue;
      const box=JSON.stringify([id,match[1]]);
      if(!byMailbox.has(box))byMailbox.set(box,[]);
      // Seed empty boxes too; UIDNEXT 1 means the first arriving message is new.
      if(!mailboxes.current.has(box))mailboxes.current.set(box,{watermark:Number(match[2])-1,keys:(byMailbox.get(box)??[]).map(row=>row.key)});
    }
    const alerts:Entry[]=[];
    for(const [box,signals] of byMailbox) {
      const next=observeInbox(signals,mailboxes.current.get(box));
      mailboxes.current.set(box,next.cursor);
      for(const row of next.added) alerts.push({channel:"email",key:row.key,target:row.target});
    }
    if(alerts.length)setAlerts(previous=>[...alerts,...previous].slice(0,40));
  },[mail,inbox.markers]);
  return <div className={styles.anchor} onKeyDown={event=>{if(event.key==="Escape"&&open){setOpen(false);event.currentTarget.querySelector("button")?.focus();}}}>
    <button className={styles.bell} type="button" aria-label={`Notificações: ${alerts.length} novos avisos`} aria-expanded={open} aria-controls={open?"atendimento-avisos":undefined} onClick={()=>setOpen(value=>!value)}><Bell size={17} aria-hidden="true"/>{alerts.length>0&&<b>{alerts.length}</b>}</button>
    <span className={styles.sr} role="status">{alerts.length>0?`${alerts.length} novos avisos no Atendimento`:""}</span>
    {open&&<section id="atendimento-avisos" className={styles.panel} aria-label="Notificações do atendimento">
      <header><strong>Notificações</strong>{alerts.length>0&&<button type="button" onClick={()=>setAlerts([])}>Limpar avisos</button>}</header>
      {alerts.length? <ul>{alerts.map(entry=><li key={entry.channel+entry.key} data-channel={entry.channel}><button type="button" onClick={()=>{
        if(entry.channel==="whatsapp")onOpenChat(entry.target);
        else {
          const message=mail.find(row=>JSON.stringify([row.accountId,row.validity,row.uid])===entry.target);
          if(message)onOpenMail(message);else onOpenBox();
        }
        setAlerts(previous=>previous.filter(row=>row.key!==entry.key||row.channel!==entry.channel));setOpen(false);
      }}>{entry.channel==="email"?<Mail size={16} aria-hidden="true"/>:<MessageSquare size={16} aria-hidden="true"/>}{entry.channel==="email"?"Novo e-mail":"Nova mensagem no WhatsApp"}</button></li>)}</ul>:<p>Nenhum aviso novo nesta sessão.</p>}
      <small>A lista de avisos internos atualiza enquanto a Central está visível.</small>
      <InboxPushSettings companyId={companyId}/>
    </section>}
  </div>;
}
