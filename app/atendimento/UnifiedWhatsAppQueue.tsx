"use client";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {useCallback,useEffect,useRef,useState} from "react";
import {Inbox,RefreshCw,Search,Clock3,MessageSquare} from "lucide-react";
import {inboxSearchMatches,inboxTimestamp} from "@/lib/chatdesk-inbox-presentation";
import {chatQueuePriority,chatUnread,comparePinnedChats,type ChatConversation} from "@/lib/chatdesk-local";
import {mergeWhatsAppRows,multiWhatsAppKey,type InboxWhatsAppChannel,type MultiWhatsAppRow} from "@/lib/whatsapp-multi-inbox";
import styles from "./additional-whatsapp.module.css";

const channels=["principal","2","3","4"] as const;
type Page={items:ChatConversation[];hasMore:boolean};
type Snapshot={channel:InboxWhatsAppChannel;items:ChatConversation[];hasMore:boolean;failed:boolean};
type Props={companyId:string;labels:Record<InboxWhatsAppChannel,string>;onOpen:(row:MultiWhatsAppRow)=>void};
export function UnifiedWhatsAppQueue(props:Props){return <UnifiedQueue key={props.companyId} {...props}/>;}
function UnifiedQueue({companyId,labels,onOpen}:Props){
 const [snapshots,setSnapshots]=useState<Snapshot[]>([]);
 const [search,setSearch]=useState("");
 const [waitingOnly,setWaitingOnly]=useState(false);
 const [busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  if(active.current)return;
  const controller=new AbortController();active.current=controller;setBusy(true);
  await Promise.all(channels.map(async(channel)=>{
   let snapshot:Snapshot;
   try{
    const path=channel==="principal"?"/api/atendimento?offset=0":"/api/whatsapp/channels/"+channel+"?offset=0";
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]);
    const response=await fetch(path,{cache:"no-store",signal,headers:{"X-Proar-Company-ID":companyId}});
    if(!response.ok)throw new Error("Fila indisponível");
    const data=await response.json() as Page;
    if(!Array.isArray(data.items)||typeof data.hasMore!=="boolean"||!data.items.every(chat=>chat&&chat.companyId===companyId&&(channel==="principal"?chat.channelId===undefined:chat.channelId===channel)&&typeof chat.phone==="string"&&Array.isArray(chat.messages)))throw new Error("Resposta inválida");
    snapshot={channel,items:data.items,hasMore:data.hasMore,failed:false};
   }catch{snapshot={channel,items:[],hasMore:false,failed:true};}
   // Independent channels render as soon as each one is confirmed. A failed channel loses stale rows.
   if(!controller.signal.aborted&&active.current===controller)setSnapshots(previous=>[...previous.filter(item=>item.channel!==channel),snapshot]);
  }));
  if(!controller.signal.aborted&&active.current===controller){active.current=null;setBusy(false);}
 },[companyId]);
 useEffect(()=>{
  const update=()=>{if(!document.hidden)void refresh();};
  update();const timer=window.setInterval(update,20000);
  return()=>{active.current?.abort();active.current=null;window.clearInterval(timer);};
 },[refresh]);
 const rows=mergeWhatsAppRows(snapshots),now=Date.now(),waiting=rows.filter(row=>chatQueuePriority(row.chat,now).waiting).length;
 const visible=[...rows].sort((a,b)=>comparePinnedChats(a.chat,b.chat)).filter(row=>(!waitingOnly||chatQueuePriority(row.chat,now).waiting)&&(inboxSearchMatches(search,[row.chat.directoryCustomerName,row.chat.name,row.chat.phone,labels[row.channel],row.chat.orderId],row.chat.phone)||row.chat.messages.some(message=>inboxSearchMatches(search,[message.text,message.mediaFileName,message.mediaKind]))));
 const failed=snapshots.filter(row=>row.failed).map(row=>labels[row.channel]);
 return <section className={styles.channel} aria-label="Fila unificada de WhatsApps">
  <header className={styles.header}><div className={styles.channelIdentity}><span className={styles.channelIcon}><Inbox size={22}/></span><div><h3>Todos os WhatsApps</h3><p>Conversas por número.</p></div></div><button type="button" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={15}/> Atualizar</button></header>
  <div className={styles.metrics}><button type="button" aria-pressed={!waitingOnly} onClick={()=>setWaitingOnly(false)}><span className={styles.metricIcon}><Inbox size={19}/></span><span><small>Conversas carregadas</small><strong>{rows.length}</strong></span></button><button type="button" aria-pressed={waitingOnly} onClick={()=>setWaitingOnly(true)}><span className={styles.metricIcon} data-tone="waiting"><Clock3 size={19}/></span><span><small>Aguardando nas carregadas</small><strong>{waiting}</strong></span></button></div><div className={styles.channelOverview}>{channels.map(channel=><span key={channel} data-channel={channel}><MessageSquare size={14}/><span title={labels[channel]}>{labels[channel]}</span><strong>{snapshots.find(row=>row.channel===channel)?.failed?"Indisponível":snapshots.find(row=>row.channel===channel)?rows.filter(row=>row.channel===channel&&chatUnread(row.chat)).length+" não lidas":"—"}{snapshots.find(row=>row.channel===channel)?.hasMore?" (parcial)":""}</strong></span>)}</div>
  <label className={styles.search}><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar cliente, telefone, mensagem ou canal" aria-label="Buscar em todos os WhatsApps"/></label>
  {failed.length>0&&<p className={styles.notice} role="status">Não foi possível consultar: {failed.join(", ")}. Os totais são parciais; atualize para conferir.</p>}
  {snapshots.some(row=>row.hasMore)&&<p className={styles.notice}>Fila parcial. Abra o número para carregar mais conversas.</p>}
  <div className={styles.unifiedList}>{visible.map(row=><button type="button" key={multiWhatsAppKey(row)} data-channel={row.channel} data-waiting={chatQueuePriority(row.chat,now).waiting} data-unread={chatUnread(row.chat)} onClick={()=>onOpen(row)}><span className={styles.contactAvatar}>{displayChatContactName(row.chat).trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join("")||"?"}</span><div><strong data-proar-client-name="" title={row.chat.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(row.chat)}</strong><small>{row.chat.phone} · {row.chat.sector}</small><span>{row.chat.messages.at(-1)?.text||"Sem mensagens"}</span></div><div><small className={styles.channelTag}>{labels[row.channel]}</small><small>{row.chat.pinnedAt?"📌 Fixada · ":""}{chatUnread(row.chat)?"Não lida · ":""}{chatQueuePriority(row.chat,now).waiting?"Aguardando resposta":row.chat.stage}</small><time dateTime={row.chat.updatedAt}>{inboxTimestamp(row.chat.updatedAt)}</time></div></button>)}</div>
  {!visible.length&&<p>{busy?"Consultando os números…":failed.length===channels.length?"Nenhuma fila pôde ser confirmada. Atualize para tentar novamente.":"Nenhuma conversa nos registros carregados."}</p>}
 </section>;
}
