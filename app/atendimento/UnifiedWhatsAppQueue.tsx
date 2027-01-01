"use client";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {useEffect,useState} from "react";
import {isChatAttended,chatWaitingLabel} from "@/lib/chatdesk-next-action";
import {InboxAttendedFilter,InboxOperationalBadge} from "./ChannelInboxControls";
import {chatOperationalStep,operationalSteps,operationalStepCounts,type OperationalStepFilter} from "@/lib/chatdesk-operational-next-step";
import {followUpStatus} from "@/lib/chatdesk-followup-operational";
import {Inbox,RefreshCw,Search,Clock3,MessageSquare} from "lucide-react";
import {chatQueuePriority,chatUnread} from "@/lib/chatdesk-local";
import {mergeWhatsAppRows,multiWhatsAppKey,type InboxWhatsAppChannel,type MultiWhatsAppRow} from "@/lib/whatsapp-multi-inbox";
import {compareUnifiedPriority,unifiedWaitingMinutes,validUnifiedSnapshot,unifiedInitialPages,unifiedMaxPages,type UnifiedSnapshot} from "@/lib/chatdesk-unified-scan";
import styles from "./additional-whatsapp.module.css";
import {attendanceAvatar,attendancePreviewText} from "./attendance-visual";

const channels=["principal","2","3","4"] as const;
export function UnifiedWhatsAppQueue({companyId,labels,onOpen}:{companyId:string;labels:Record<InboxWhatsAppChannel,string>;onOpen:(row:MultiWhatsAppRow)=>void}){
 const [snapshots,setSnapshots]=useState<UnifiedSnapshot[]>([]);
 const [search,setSearch]=useState("");
 const [waitingOnly,setWaitingOnly]=useState(false);
 const [attended,setAttended]=useState(false);
 const [returnView,setReturnView]=useState<"all"|"pending"|"overdue">("all");
 const [busy,setBusy]=useState(true);
 const [depth,setDepth]=useState(unifiedInitialPages);
 const [refreshVersion,setRefreshVersion]=useState(0);
 const [step,setStep]=useState<OperationalStepFilter>("all");
 const [checkedAt,setCheckedAt]=useState("");
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(timer);},[]);
 useEffect(()=>{
  const controller=new AbortController();let running=false;
  async function refresh(){
   if(running||controller.signal.aborted)return;
   running=true;setBusy(true);
   const result=await Promise.all(channels.map(async(channel):Promise<UnifiedSnapshot>=>{
    const pageController=new AbortController(),abort=()=>pageController.abort();
    if(controller.signal.aborted)abort();else controller.signal.addEventListener("abort",abort,{once:true});
    const timeout=window.setTimeout(abort,18000);
    try{
     const params=new URLSearchParams({channel,depth:String(depth)});
     const response=await fetch("/api/atendimento/fila?"+params,{cache:"no-store",signal:pageController.signal,headers:{"X-Proar-Company-ID":companyId}});
     if(!response.ok)throw new Error("Fila indisponível");
     const data=await response.json();
     if(!validUnifiedSnapshot(data,companyId,channel,depth))throw new Error("Origem da fila inválida");
     return data;
    }catch{return {channel,items:[],pages:0,hasMore:false,unstable:false,failed:true};}
    finally{window.clearTimeout(timeout);controller.signal.removeEventListener("abort",abort);}
   }));
   running=false;
   if(!controller.signal.aborted){setSnapshots(result);setCheckedAt(new Date().toISOString());setNow(Date.now());setBusy(false);}
  }
  void refresh();
  // Deep reviews stay manual; refreshing hundreds of conversations repeatedly
  // would burden the service while the attendant is working.
  const timer=depth===unifiedInitialPages?window.setInterval(()=>{if(!document.hidden)void refresh();},60000):undefined;
  return()=>{controller.abort();if(timer!==undefined)window.clearInterval(timer);};
 },[companyId,depth,refreshVersion]);
 const rows=mergeWhatsAppRows(snapshots).filter(row=>row.chat.companyId===companyId),waiting=rows.filter(row=>!row.chat.optOut&&!isChatAttended(row.chat)&&chatQueuePriority(row.chat,now).waiting).length;
 const returns=rows.filter(row=>followUpStatus(row.chat,now)!==null),overdue=returns.filter(row=>followUpStatus(row.chat,now)==="overdue");
 const attendedRows=rows.filter(row=>isChatAttended(row.chat)||row.chat.stage==="Concluído");
 const activeRows=rows.filter(row=>!isChatAttended(row.chat)&&row.chat.stage!=="Concluído");
 const counts=operationalStepCounts(rows.map(row=>row.chat),now);
 const visible=[...(returnView==="overdue"?overdue:returnView==="pending"?returns:attended?attendedRows:activeRows)].sort((a,b)=>returnView!=="all"?(Date.parse(a.chat.followUpTask?.dueAt||"")||Infinity)-(Date.parse(b.chat.followUpTask?.dueAt||"")||Infinity):compareUnifiedPriority(a,b,now)).filter(row=>(step==="all"||chatOperationalStep(row.chat,now)===step)&&(!waitingOnly||!row.chat.optOut&&chatQueuePriority(row.chat,now).waiting)&&[row.chat.directoryCustomerName,row.chat.name,row.chat.phone,labels[row.channel],row.chat.messages.at(-1)?.text].some(value=>value?.toLowerCase().includes(search.toLowerCase())));
 const failed=snapshots.filter(row=>row.failed).map(row=>labels[row.channel]);
 const hasMore=snapshots.some(row=>row.hasMore),unstable=snapshots.some(row=>row.unstable),partial=hasMore||unstable||failed.length>0||snapshots.length!==channels.length;
 return <section className={styles.channel} aria-label="Fila unificada de WhatsApps">
  <header className={styles.header}><div className={styles.channelIdentity}><span className={styles.channelIcon}><Inbox size={22}/></span><div><h3>Todos os WhatsApps</h3><p>Conversas por número.</p></div></div><button type="button" disabled={busy} onClick={()=>setRefreshVersion(v=>v+1)}><RefreshCw size={15}/> Atualizar</button></header>
  <div className={styles.metrics}><button type="button" aria-pressed={!waitingOnly&&!attended&&returnView==="all"&&step==="all"} onClick={()=>{setAttended(false);setWaitingOnly(false);setReturnView("all");setStep("all");}}><span className={styles.metricIcon}><Inbox size={19}/></span><span><small>Conversas</small><strong>{activeRows.length}</strong></span></button><button type="button" aria-pressed={waitingOnly&&!attended&&returnView==="all"&&step==="all"} onClick={()=>{setAttended(false);setWaitingOnly(true);setReturnView("all");setStep("all");}}><span className={styles.metricIcon} data-tone="waiting"><Clock3 size={19}/></span><span><small>Aguardando</small><strong>{waiting}</strong></span></button></div><div className={styles.channelOverview}>{channels.map(channel=><span key={channel} data-channel={channel}><MessageSquare size={14}/><span title={labels[channel]}>{labels[channel]}</span><strong>{snapshots.find(row=>row.channel===channel)?.failed?(snapshots.find(row=>row.channel===channel)?.pages?"Consulta parcial":"Indisponível"):snapshots.find(row=>row.channel===channel)?rows.filter(row=>row.channel===channel&&chatUnread(row.chat)).length+" não lidas":"—"}{snapshots.find(row=>row.channel===channel)?.hasMore?" (parcial)":""}</strong></span>)}</div>
  <div className={styles.unifiedFilters}><InboxAttendedFilter count={attendedRows.length} active={attended} onToggle={()=>{setAttended(value=>!value);setWaitingOnly(false);setReturnView("all");setStep("all");}}/><label className={styles.returnFilter}>Retornos internos<select aria-label="Filtrar retornos em todos os WhatsApps" value={returnView} onChange={event=>{setReturnView(event.target.value==="pending"?"pending":event.target.value==="overdue"?"overdue":"all");setWaitingOnly(false);setAttended(false);setStep("all");}}><option value="all">Todas as conversas</option><option value="pending">Retornos pendentes ({returns.length})</option><option value="overdue">Retornos vencidos ({overdue.length})</option></select><small>Inclui tarefas vinculadas a conversas atendidas; contagem dos registros carregados.</small></label><label className={styles.returnFilter}>Próxima ação<select aria-label="Filtrar próxima ação em todos os WhatsApps" value={step} onChange={event=>{const value=event.target.value as OperationalStepFilter;setStep(value);setWaitingOnly(false);setAttended(value==="closed");setReturnView("all");}}><option value="all">Todas as próximas ações</option>{Object.entries(operationalSteps).map(([key,label])=><option key={key} value={key}>{label} ({counts[key as keyof typeof counts]})</option>)}</select></label></div><label className={styles.search}><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar cliente, telefone ou canal" aria-label="Buscar em todos os WhatsApps"/></label>
  {failed.length>0&&<p className={styles.notice} role="status">Não foi possível consultar: {failed.join(", ")}. Atualize para conferir.</p>}
  <div className={styles.unifiedCoverage} role="status"><span>{rows.length} conversas consultadas · {visible.length} no filtro{checkedAt?" · conferido às "+new Date(checkedAt).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"}):""}</span><small>{busy?"Consultando os números…":partial?"Consulta parcial. Os números e filtros representam os registros carregados.":"Fim das páginas consultadas; a fila pode mudar com novas mensagens."}{depth>unifiedInitialPages?" Atualização manual neste recorte ampliado.":""}</small>{unstable&&<small>A fila mudou ou apresentou registros inconsistentes durante a leitura. Atualize para conferir.</small>}{hasMore&&<button type="button" disabled={busy||depth>=unifiedMaxPages} onClick={()=>setDepth(v=>Math.min(unifiedMaxPages,v+2))}>{depth>=unifiedMaxPages?"Limite deste recorte atingido":"Carregar mais conversas por número"}</button>}{depth>=unifiedMaxPages&&hasMore&&<small>Abra o número específico para continuar a consulta.</small>}</div>
  <div className={styles.unifiedList}>{visible.map(row=><button type="button" key={multiWhatsAppKey(row)} data-channel={row.channel} data-waiting={chatQueuePriority(row.chat,now).waiting} data-urgent={!row.chat.optOut&&chatQueuePriority(row.chat,now).urgent} data-unread={chatUnread(row.chat)} onClick={()=>onOpen(row)}><span className={styles.contactAvatar}>{attendanceAvatar(displayChatContactName(row.chat),row.chat.phone).initials}</span><div><strong data-proar-client-name="" title={row.chat.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(row.chat)}</strong><small>{row.chat.phone} · {row.chat.sector}</small><span>{returnView!=="all"&&row.chat.followUpTask?row.chat.followUpTask.note:attendancePreviewText(row.chat.messages.at(-1))||"Sem mensagens"}</span></div><div><small className={styles.channelTag}>{labels[row.channel]}</small><small>{row.chat.pinnedAt?"📌 Fixada · ":""}{chatUnread(row.chat)?"Não lida · ":""}{!row.chat.optOut&&chatQueuePriority(row.chat,now).waiting?"Aguardando resposta":row.chat.stage}</small><InboxOperationalBadge step={chatOperationalStep(row.chat,now)}/>{!row.chat.optOut&&chatQueuePriority(row.chat,now).urgent&&<small className={styles.unifiedUrgent}>Urgente</small>}{!row.chat.optOut&&chatQueuePriority(row.chat,now).waiting&&<small>{chatWaitingLabel(unifiedWaitingMinutes(row.chat,now))} sem resposta</small>}{followUpStatus(row.chat,now)&&<small data-return-state={followUpStatus(row.chat,now)}>{followUpStatus(row.chat,now)==="overdue"?"Retorno vencido":"Retorno pendente"} · {Number.isFinite(Date.parse(row.chat.followUpTask!.dueAt))?new Date(row.chat.followUpTask!.dueAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}):"Prazo a conferir"}{row.chat.optOut?" · contato bloqueado":""}</small>}<time>{new Date(row.chat.updatedAt).toLocaleString("pt-BR")}</time></div></button>)}</div>
  {!visible.length&&<p>{busy?"Consultando os números…":returnView!=="all"?"Nenhum retorno nesta parte da fila.":"Nenhuma conversa nos registros carregados."}</p>}
 </section>;
}
