"use client";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {useCallback,useEffect,useState} from "react";
import {isChatAttended} from "@/lib/chatdesk-next-action";
import {InboxAttendedFilter,InboxOperationalBadge} from "./ChannelInboxControls";
import {chatOperationalStep} from "@/lib/chatdesk-operational-next-step";
import {followUpStatus} from "@/lib/chatdesk-followup-operational";
import {Inbox,RefreshCw,Search,Clock3,MessageSquare} from "lucide-react";
import {chatQueuePriority,chatUnread,comparePinnedChats,type ChatConversation} from "@/lib/chatdesk-local";
import {mergeWhatsAppRows,multiWhatsAppKey,type InboxWhatsAppChannel,type MultiWhatsAppRow} from "@/lib/whatsapp-multi-inbox";
import styles from "./additional-whatsapp.module.css";

const channels=["principal","2","3","4"] as const;
type Page={items:ChatConversation[];hasMore:boolean};
type Snapshot={channel:InboxWhatsAppChannel;items:ChatConversation[];hasMore:boolean;failed:boolean};
export function UnifiedWhatsAppQueue({companyId,labels,onOpen}:{companyId:string;labels:Record<InboxWhatsAppChannel,string>;onOpen:(row:MultiWhatsAppRow)=>void}){
 const [snapshots,setSnapshots]=useState<Snapshot[]>([]);
 const [search,setSearch]=useState("");
 const [waitingOnly,setWaitingOnly]=useState(false);
 const [attended,setAttended]=useState(false);
 const [returnView,setReturnView]=useState<"all"|"pending"|"overdue">("all");
 const [busy,setBusy]=useState(false);
 const refresh=useCallback(async(signal:AbortSignal)=>{
  setBusy(true);
  const result=await Promise.all(channels.map(async(channel):Promise<Snapshot>=>{
   try{
    const path=channel==="principal"?"/api/atendimento?offset=0":"/api/whatsapp/channels/"+channel+"?offset=0";
    const response=await fetch(path,{cache:"no-store",signal,headers:{"X-Proar-Company-ID":companyId}});
    if(!response.ok)throw new Error("Fila indisponível");
    const data=await response.json() as Page;
    if(!Array.isArray(data.items))throw new Error("Resposta inválida");
    return {channel,items:data.items.filter(chat=>chat.companyId===companyId),hasMore:data.hasMore,failed:false};
   }catch{return {channel,items:[],hasMore:false,failed:true};}
  }));
  if(!signal.aborted){setSnapshots(result);setBusy(false);}
 },[companyId]);
 useEffect(()=>{
  const controller=new AbortController();
  const update=()=>void refresh(controller.signal);
  update();const timer=window.setInterval(update,20000);
  return()=>{controller.abort();window.clearInterval(timer);};
 },[refresh]);
 const rows=mergeWhatsAppRows(snapshots),now=Date.now(),waiting=rows.filter(row=>!row.chat.optOut&&!isChatAttended(row.chat)&&chatQueuePriority(row.chat,now).waiting).length;
 const returns=rows.filter(row=>followUpStatus(row.chat,now)!==null),overdue=returns.filter(row=>followUpStatus(row.chat,now)==="overdue");
 const activeRows=rows.filter(row=>!isChatAttended(row.chat));
 const attendedRows=rows.filter(row=>isChatAttended(row.chat));
 const visible=[...(returnView==="overdue"?overdue:returnView==="pending"?returns:attended?attendedRows:activeRows)].sort((a,b)=>returnView!=="all"?(Date.parse(a.chat.followUpTask?.dueAt||"")||Infinity)-(Date.parse(b.chat.followUpTask?.dueAt||"")||Infinity):comparePinnedChats(a.chat,b.chat)).filter(row=>(!waitingOnly||!row.chat.optOut&&chatQueuePriority(row.chat,now).waiting)&&[row.chat.directoryCustomerName,row.chat.name,row.chat.phone,labels[row.channel],row.chat.messages.at(-1)?.text].some(value=>value?.toLowerCase().includes(search.toLowerCase())));
 const failed=snapshots.filter(row=>row.failed).map(row=>labels[row.channel]);
 return <section className={styles.channel} aria-label="Fila unificada de WhatsApps">
  <header className={styles.header}><div className={styles.channelIdentity}><span className={styles.channelIcon}><Inbox size={22}/></span><div><h3>Todos os WhatsApps</h3><p>Conversas por número.</p></div></div><button type="button" disabled={busy} onClick={()=>void refresh(new AbortController().signal)}><RefreshCw size={15}/> Atualizar</button></header>
  <div className={styles.metrics}><button type="button" aria-pressed={!waitingOnly&&!attended&&returnView==="all"} onClick={()=>{setAttended(false);setWaitingOnly(false);setReturnView("all");}}><span className={styles.metricIcon}><Inbox size={19}/></span><span><small>Conversas</small><strong>{activeRows.length}</strong></span></button><button type="button" aria-pressed={waitingOnly&&!attended&&returnView==="all"} onClick={()=>{setAttended(false);setWaitingOnly(true);setReturnView("all");}}><span className={styles.metricIcon} data-tone="waiting"><Clock3 size={19}/></span><span><small>Aguardando</small><strong>{waiting}</strong></span></button></div><div className={styles.channelOverview}>{channels.map(channel=><span key={channel} data-channel={channel}><MessageSquare size={14}/><span title={labels[channel]}>{labels[channel]}</span><strong>{snapshots.find(row=>row.channel===channel)?.failed?"Indisponível":snapshots.find(row=>row.channel===channel)?rows.filter(row=>row.channel===channel&&chatUnread(row.chat)).length+" não lidas":"—"}{snapshots.find(row=>row.channel===channel)?.hasMore?" (parcial)":""}</strong></span>)}</div>
  <InboxAttendedFilter count={attendedRows.length} active={attended} onToggle={()=>{setAttended(value=>!value);setWaitingOnly(false);setReturnView("all");}}/><label className={styles.returnFilter}>Retornos internos<select aria-label="Filtrar retornos em todos os WhatsApps" value={returnView} onChange={event=>{setReturnView(event.target.value==="pending"?"pending":event.target.value==="overdue"?"overdue":"all");setWaitingOnly(false);setAttended(false);}}><option value="all">Todas as conversas</option><option value="pending">Retornos pendentes ({returns.length})</option><option value="overdue">Retornos vencidos ({overdue.length})</option></select><small>Inclui tarefas vinculadas a conversas atendidas; contagem dos registros carregados.</small></label><label className={styles.search}><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar cliente, telefone ou canal" aria-label="Buscar em todos os WhatsApps"/></label>
  {failed.length>0&&<p className={styles.notice} role="status">Não foi possível consultar: {failed.join(", ")}. Atualize para conferir.</p>}
  {snapshots.some(row=>row.hasMore)&&<p className={styles.notice}>Fila parcial. Abra o número para carregar mais conversas.</p>}
  <div className={styles.unifiedList}>{visible.map(row=><button type="button" key={multiWhatsAppKey(row)} data-channel={row.channel} data-waiting={chatQueuePriority(row.chat,now).waiting} data-unread={chatUnread(row.chat)} onClick={()=>onOpen(row)}><span className={styles.contactAvatar}>{displayChatContactName(row.chat).trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join("")||"?"}</span><div><strong data-proar-client-name="" title={row.chat.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(row.chat)}</strong><small>{row.chat.phone} · {row.chat.sector}</small><span>{returnView!=="all"&&row.chat.followUpTask?row.chat.followUpTask.note:row.chat.messages.at(-1)?.text||"Sem mensagens"}</span></div><div><small className={styles.channelTag}>{labels[row.channel]}</small><small>{row.chat.pinnedAt?"📌 Fixada · ":""}{chatUnread(row.chat)?"Não lida · ":""}{!row.chat.optOut&&chatQueuePriority(row.chat,now).waiting?"Aguardando resposta":row.chat.stage}</small><InboxOperationalBadge step={chatOperationalStep(row.chat,now)}/>{followUpStatus(row.chat,now)&&<small data-return-state={followUpStatus(row.chat,now)}>{followUpStatus(row.chat,now)==="overdue"?"Retorno vencido":"Retorno pendente"} · {Number.isFinite(Date.parse(row.chat.followUpTask!.dueAt))?new Date(row.chat.followUpTask!.dueAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}):"Prazo a conferir"}{row.chat.optOut?" · contato bloqueado":""}</small>}<time>{new Date(row.chat.updatedAt).toLocaleString("pt-BR")}</time></div></button>)}</div>
  {!visible.length&&<p>{busy?"Consultando os números…":returnView!=="all"?"Nenhum retorno nesta parte da fila.":"Nenhuma conversa nos registros carregados."}</p>}
 </section>;
}
