"use client";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import {normalizeWhatsAppPhone} from "@/lib/chatdesk-phone";
import {ChatdeskSystemActions} from "@/components/ChatdeskSystemActions";
import Link from "next/link";
import {messageVisualKind,messageVisualLabel} from "@/lib/chatdesk-message-visual";
import {isChatAttended,latestChatInbound} from "@/lib/chatdesk-next-action";
import {matchesInboxQuickView} from "@/lib/chatdesk-work-filter";
import {LegacyGroupAudit} from "./LegacyGroupAudit";
import {hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
import {Fragment,useCallback,useEffect,useRef,useState,type Dispatch,type SetStateAction,type FormEvent} from "react";
import {AttendanceCopilot} from "./AttendanceCopilot";
import {AttendanceSupervision} from "./AttendanceSupervision";
import {changeExtraDraftText,changeExtraDraftQuote,emptyExtraDraft,extraDraftKey,setExtraDraft,type ExtraDraft,type ExtraDraftStore,type ExtraQuote} from "@/lib/chatdesk-extra-drafts";
import {fillQuickReply,unfilledQuickReplyFields} from "@/lib/chatdesk-quick-reply-vars";
import {defaultChatQuickReplies,type LocalChatSettings} from "@/lib/chatdesk-local";
import {chatServiceLevel,serviceLevelLabel,type ServiceLevelSettings} from "@/lib/chatdesk-service-level";
import {ChatdeskCustomerContext} from "@/components/ChatdeskCustomerContext";
import {LinkedEmailHistory} from "./LinkedEmailHistory";
import {InboundCustomerBadge} from "./InboundCustomerBadge";
import {MessageSquare,Plug,RefreshCw,Send,Search,Settings2,Clock3,Inbox,ArrowLeft,ShieldCheck,Bot,X,Check,EllipsisVertical,PanelRight,UserRoundCheck,StickyNote,RotateCcw} from "lucide-react";
import {chatdeskSummary,humanWaitingChats} from "@/lib/chatdesk-summary";
import {chatQueuePriority,chatUnread,comparePinnedChats,sortChatQueue,chatSectors,type ChatSector,type ChatConversation} from "@/lib/chatdesk-local";
import type {ChannelProfile} from "@/lib/whatsapp-channel-profile";
import type {AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import styles from "./additional-whatsapp.module.css";
import {WhatsAppMessageActions} from "./WhatsAppMessageActions";
import {WhatsAppShareDraft} from "./WhatsAppShareDraft";
import {MediaUpload} from "./MediaUpload";
import {WhatsAppHistory} from "./WhatsAppHistory";
import {WhatsAppAttachment} from "./WhatsAppAttachment";
import {UnifiedWhatsAppQueue} from "./UnifiedWhatsAppQueue";
import {InboxQueueTitle,InboxQueueSearch,InboxQuickFilters,InboxAttendedFilter,InboxQueueSettings,InboxLoadedSummary,InboxRowComplete,InboxOperationalBadge} from "./ChannelInboxControls";
import {chatOperationalStep,operationalStepCounts,type OperationalStepFilter} from "../../lib/chatdesk-operational-next-step";
import type {MultiWhatsAppRow} from "@/lib/whatsapp-multi-inbox";

const channels=["2","3","4"] as const;
const contactInitials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>word[0]?.toUpperCase()).join("")||"?";
const previewMessage=(message?:ChatConversation["messages"][number])=>message?.mediaKind?`${message.mediaKind.slice(0,1).toUpperCase()+message.mediaKind.slice(1)}${message.mediaFileName?" · "+message.mediaFileName:""}`:message?.text==="Mensagem sem texto. Consulte o anexo no WhatsApp."?"Anexo no WhatsApp · tipo não identificado":message?.text||"Sem mensagens";
const dayKey=(value:string)=>{const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"";};
const shortTime=(value:string)=>{const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";};
type Connection={review?:{count:number;partial:boolean}|null;accountNumber?:string;configured:boolean;state:"open"|"connecting"|"close";exists?:boolean;qr?:string};
type Page={items:ChatConversation[];hasMore:boolean;nextOffset:number;visibleSectors?:ChatSector[]};
type Thread={chat:ChatConversation;canReply:boolean;canManage:boolean;canMarkAnswered:boolean};
type DraftProps={operator:string;agentName:string;writeSectors:ChatSector[];draftStore:ExtraDraftStore;setDraftStore:Dispatch<SetStateAction<ExtraDraftStore>>;settings?:LocalChatSettings;serviceLevel:ServiceLevelSettings};
type Props=DraftProps&{initialWaiting?:boolean;compact?:boolean;companyId:string;accounts:{channel:string;accountNumber?:string;conflict?:boolean;label?:string}[];onAccountsChanged:()=>void;initialChannel?:AdditionalWhatsAppChannel|"all";defaultAccountNumber?:string;admin:boolean;onMain:(phone?:string)=>void};
function ChannelInbox({companyId,admin,channel,onProfile,initialPhone,initialWaiting=false,operator,agentName,writeSectors,draftStore,setDraftStore,settings,serviceLevel}:DraftProps&{companyId:string;admin:boolean;channel:AdditionalWhatsAppChannel;onProfile:(profile:ChannelProfile)=>void;initialPhone:string;initialWaiting?:boolean}){
  const [profile,setProfile]=useState<ChannelProfile|null>(null);
  const [editProfile,setEditProfile]=useState<ChannelProfile|null>(null);
  const [queueView,setQueueViewState]=useState<"all"|"waiting"|"unread"|"pinned"|"mine"|"attended">(initialWaiting?"waiting":"all");
  const [operationalStep,setOperationalStep]=useState<OperationalStepFilter>("all");
  function setQueueView(value:typeof queueView){setQueueViewState(value);setOperationalStep("all");}
  useEffect(()=>{if(initialWaiting){setQueueViewState("waiting");setOperationalStep("all");}},[initialWaiting]);
  const [connection,setConnection]=useState<Connection|null>(null);
  const [items,setItems]=useState<ChatConversation[]>([]);
  const [queueClock,setQueueClock]=useState(()=>Date.now());
  const [nextOffset,setNextOffset]=useState<number|null>(null);
  const [selected,setSelected]=useState(initialPhone);
  const [thread,setThread]=useState<Thread|null>(null);
  const [note,setNote]=useState(false);
  const [threadQuery,setThreadQuery]=useState("");
  const draftKey=(phone:string)=>extraDraftKey(companyId,operator,channel,connection?.accountNumber,phone);
  const entry=draftStore[draftKey(selected)]||emptyExtraDraft;
  const messageDraft=entry.reply,noteDraft=entry.note,replyQuote=entry.quote;
  const patchFor=(phone:string,update:(previous:ExtraDraft)=>ExtraDraft)=>setDraftStore(previous=>setExtraDraft(previous,draftKey(phone),update));
  const setMessageDraft=(update:string|((previous:string)=>string))=>patchFor(selected,previous=>changeExtraDraftText(previous,"reply",update));
  const setNoteDraft=(update:string|((previous:string)=>string))=>patchFor(selected,previous=>changeExtraDraftText(previous,"note",update));
  const setReplyQuote=(quote:ExtraQuote|null)=>patchFor(selected,previous=>changeExtraDraftQuote(previous,quote));
  const draft=note?noteDraft:messageDraft,setDraft=note?setNoteDraft:setMessageDraft;
  const quickReplies=(settings?.quickReplies??defaultChatQuickReplies).filter(reply=>reply.sector==="Todos"||reply.sector===thread?.chat.sector);
  const [showCustomer,setShowCustomer]=useState(false);
  const [showActions,setShowActions]=useState(false);
  const unfilledFields=unfilledQuickReplyFields(messageDraft);
  const [search,setSearch]=useState("");
  const [sectorFilter,setSectorFilter]=useState<ChatSector|"Todos">("Todos"),[readSectors,setReadSectors]=useState<ChatSector[]>([]);
  const [orderBy,setOrderBy]=useState<"recent"|"priority">("priority");
  const [lookupOpen,setLookupOpen]=useState(false),[lookupNumber,setLookupNumber]=useState(""),[lookupBusy,setLookupBusy]=useState(false),[lookupNotice,setLookupNotice]=useState("");
  const lookupRef=useRef<AbortController|null>(null);
  useEffect(()=>()=>lookupRef.current?.abort(),[]);

  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [rowCompleting,setRowCompleting]=useState("");
  const lock=useRef(false);
  const endpoint="/api/whatsapp/channels/"+channel;
  const request=useCallback(async <T,>(query="",body?:object,signal?:AbortSignal):Promise<T>=>{
    const response=await fetch(endpoint+query,{method:body?"POST":"GET",cache:"no-store",signal,headers:{"X-Proar-Company-ID":companyId,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Canal indisponível.");
    return data as T;
  },[endpoint,companyId]);
  async function lookupConversation(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lookupRef.current)return;
    let phone:string;try{phone=normalizeWhatsAppPhone(lookupNumber);}catch(error){setLookupNotice(error instanceof Error?error.message:"Informe o número com DDD.");return;}
    const controller=new AbortController();lookupRef.current=controller;setLookupBusy(true);setLookupNotice("");
    try{
      const result=await request<Thread>("?phone="+encodeURIComponent(phone),undefined,controller.signal);
      if(controller.signal.aborted)return;
      if(result.chat.companyId!==companyId||result.chat.channelId!==channel||result.chat.phone!==phone)throw new Error("Conversa não confirmada neste número.");
      if(!result.chat.messages.some(m=>m.direction==="in"))throw new Error("Não há mensagem recebida deste contato neste canal.");
      setThread(result);setSelected(phone);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setLookupOpen(false);setLookupNumber("");setNotice("");
    }catch(error){if(!controller.signal.aborted)setLookupNotice(error instanceof Error?error.message:"Não foi possível localizar a conversa neste canal.");}
    finally{if(lookupRef.current===controller){lookupRef.current=null;if(!controller.signal.aborted)setLookupBusy(false);}}
  }
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    const [page,status]=await Promise.all([request<Page>("",undefined,signal),request<Connection>("?connection=1",undefined,signal)]);
    if(signal?.aborted)return;
    const visibleItems=page.items.filter(item=>item.companyId===companyId&&item.channelId===channel);
    const allowed=chatSectors.filter(sector=>Array.isArray(page.visibleSectors)?page.visibleSectors.includes(sector):visibleItems.some(item=>item.sector===sector));
    setReadSectors(allowed);setSectorFilter(current=>current==="Todos"||allowed.includes(current)?current:"Todos");
    setItems(visibleItems);setQueueClock(Date.now());setNextOffset(page.hasMore?page.nextOffset:null);
    setConnection(previous=>({...status,qr:status.state==="connecting"?previous?.qr:undefined}));
    setNotice(previous=>previous==="Não foi possível atualizar o canal. Confira a conexão."?"":previous);
  },[request,companyId,channel]);
  useEffect(()=>{
    const controller=new AbortController();
    const update=()=>void refresh(controller.signal).catch(()=>{if(!controller.signal.aborted)setNotice("Não foi possível atualizar o canal. Confira a conexão.");});
    update();
    void request<{profile:ChannelProfile}>("?profile=1",undefined,controller.signal).then(data=>{if(!controller.signal.aborted){setProfile(data.profile);onProfile(data.profile);}}).catch(()=>{if(!controller.signal.aborted)setNotice("Não foi possível consultar a configuração do canal.");});
    const timer=window.setInterval(update,15000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[refresh,request,onProfile]);
  const loadThread=useCallback(async(phone:string,signal?:AbortSignal)=>{
    if(!phone)return;
    const result=await request<Thread>("?phone="+encodeURIComponent(phone),undefined,signal);
    if(result.chat.companyId!==companyId||result.chat.channelId!==channel||result.chat.phone!==phone)throw new Error("Conversa de outro número recusada.");
    if(!signal?.aborted)setThread(previous=>previous&&JSON.stringify(previous)===JSON.stringify(result)?previous:result);
  },[request,companyId,channel]);
  useEffect(()=>{
    if(!selected)return;
    const controller=new AbortController();
    const update=()=>void loadThread(selected,controller.signal).catch(()=>{if(!controller.signal.aborted){setThread(null);setNotice("Conversa indisponível. Atualize a fila.");}});
    update();
    const timer=window.setInterval(update,10000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[selected,loadThread]);
  useEffect(()=>{
    if(!connection?.qr)return;
    const timer=window.setTimeout(()=>setConnection(previous=>previous?{...previous,qr:undefined}:null),45000);
    return()=>window.clearTimeout(timer);
  },[connection?.qr]);
  const pair=async()=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice("");
    try{const status=await request<Connection>("",{action:"pair"});setConnection(status);setNotice(status.state==="open"?"Recebimento configurado.":"Leia o QR Code com um número empresarial diferente do principal.");}
    catch(error){setNotice(error instanceof Error?error.message:"Falha ao preparar o canal.");}
    finally{lock.current=false;setBusy(false);}
  };
  const send=async()=>{
    if(lock.current||(!note&&unfilledFields.length>0)||!draftKey(selected)||!draft.trim()||!selected||thread?.chat.phone!==selected||(note?!thread.canManage:!thread.canReply||connection?.state!=="open"||!connection.accountNumber))return;
    const legacy=!note&&hasLegacyWhatsAppHistory(thread.chat);
    if(legacy&&!window.confirm("Este histórico tem mensagens antigas de origem não comprovada. Enviar pelo número "+formatWhatsAppNumber(connection?.accountNumber)+"?"))return;
    lock.current=true;setBusy(true);setNotice("");const operationId=(note?entry.noteId:entry.replyId)||crypto.randomUUID();patchFor(selected,previous=>({...previous,[note?"noteId":"replyId"]:operationId}));
    try{
      const result=await request<{status:string;message:string}>("",{action:note?"note":"send",phone:selected,text:draft,requestId:operationId,...(!note?{expectedAccountNumber:connection?.accountNumber,legacyConfirmed:legacy}:{}),...(!note&&replyQuote?{quoteId:replyQuote.id,quoteDirection:replyQuote.direction}:{})});
      setNotice(note?"Nota interna salva.":result.message);if(note||result.status==="accepted"){patchFor(selected,previous=>note?(previous.note===draft&&previous.noteId===operationId?{...previous,note:"",noteId:undefined}:previous):(previous.reply===draft&&previous.replyId===operationId?{...previous,reply:"",quote:null,replyId:undefined}:previous));}
      await loadThread(selected);await refresh();
    }catch(error){setNotice((error instanceof Error?error.message:"Envio sem confirmação.")+" Confira o histórico antes de repetir.");}
    finally{lock.current=false;setBusy(false);}
  };
  const more=async()=>{
    if(nextOffset===null||busy)return;
    setBusy(true);
    try{const page=await request<Page>("?offset="+nextOffset);setItems(previous=>[...new Map([...previous,...page.items.filter(item=>item.companyId===companyId&&item.channelId===channel)].map(item=>[item.phone,item])).values()]);setNextOffset(page.hasMore?page.nextOffset:null);}
    catch{setNotice("Não foi possível carregar mais conversas.");}finally{setBusy(false);}
  };
  const saveProfile=async()=>{
    if(!editProfile||lock.current)return;
    lock.current=true;setBusy(true);setNotice("");
    try{const result=await request<{profile:ChannelProfile}>("",{action:"profile",profile:editProfile});setProfile(result.profile);onProfile(result.profile);setEditProfile(null);setNotice("Configuração salva. O departamento vale para novas conversas.");}
    catch(error){setNotice(error instanceof Error?error.message:"Falha ao salvar.");}finally{lock.current=false;setBusy(false);}
  };
  const savePilot=async(enabled:boolean)=>{
    if(!profile||lock.current||enabled&&!connection?.accountNumber)return;
    if(enabled&&!window.confirm("Ativar somente o piloto deste número, limitado ao contato de teste registrado na empresa?"))return;
    lock.current=true;setBusy(true);setNotice("");
    try{const result=await request<{profile:ChannelProfile;message:string}>("",{action:"assistantPilot",enabled,revision:profile.revision,expectedAccountNumber:connection?.accountNumber});setProfile(result.profile);onProfile(result.profile);setEditProfile(null);setNotice(result.message);}
    catch(error){setNotice(error instanceof Error?error.message:"Não foi possível configurar o piloto.");}finally{lock.current=false;setBusy(false);}
  };
  const workflow=async(action:string,extra:Record<string,unknown>={})=>{
    if(lock.current||!selected||thread?.chat.phone!==selected||!thread.canManage)return;
    if(action==="markAttended"&&(messageDraft.trim()||noteDraft.trim())){setNotice("Há um rascunho pendente. Envie ou limpe antes de marcar como atendido.");return;}
    lock.current=true;setBusy(true);setNotice("");
    try{const saved=await request<{saved?:boolean}>("",{action,phone:selected,requestId:crypto.randomUUID(),...extra});if((action==="markAttended"||action==="reopenAttended")&&!saved.saved)throw new Error("Alteração não confirmada. Atualize a fila.");await loadThread(selected);await refresh();if(action==="markAttended"){setSelected("");setThread(null);setShowCustomer(false);setShowActions(false);setQueueView("all");}if(action==="reopenAttended")setQueueView("all");setNotice(action==="markAttended"?"Atendimento concluído. Histórico preservado em Atendidos.":action==="reopenAttended"?"Atendimento reaberto.":"Atendimento atualizado.");}
    catch(error){setNotice(error instanceof Error?error.message:"Não foi possível atualizar.");}finally{lock.current=false;setBusy(false);}
  };
  const canCompleteRow=(item:ChatConversation)=>Boolean((admin||writeSectors.includes(item.sector))&&(admin||!item.assignee||item.assignee===operator));
  const completeRow=async(item:ChatConversation)=>{
    if(lock.current||!canCompleteRow(item)||item.companyId!==companyId||item.channelId!==channel)return;
    const attended=isChatAttended(item),pendingDraft=draftStore[draftKey(item.phone)];
    if(!attended&&(pendingDraft?.reply.trim()||pendingDraft?.note.trim())){setNotice("Há um rascunho pendente. Envie ou limpe antes de concluir.");return;}
    lock.current=true;setBusy(true);setRowCompleting(item.phone);setNotice("");
    try{const saved=await request<{saved?:boolean}>("",{action:attended?"reopenAttended":"markAttended",phone:item.phone,inboundId:latestChatInbound(item)?.id||"",requestId:crypto.randomUUID()});if(!saved.saved)throw new Error("Alteração não confirmada. Atualize a fila.");
      if(selected===item.phone){if(!attended){setSelected("");setThread(null);setShowCustomer(false);setShowActions(false);}else await loadThread(item.phone);}
      const success=attended?"Atendimento reaberto.":"Atendimento concluído. Histórico preservado em Atendidos.";setNotice(success);await refresh().catch(()=>setNotice(success+" Não foi possível atualizar a fila."));
    }catch(error){setNotice(error instanceof Error?error.message:"Alteração não confirmada. Atualize a fila.");void refresh().catch(()=>{});}
    finally{lock.current=false;setBusy(false);setRowCompleting("");}
  };
  const channelName=profile?.name||"WhatsApp "+channel;
  const sectorItems=sectorFilter==="Todos"?items:items.filter(item=>item.sector===sectorFilter);
  const activeItems=sectorItems.filter(item=>!isChatAttended(item));
  const attendedItems=sectorItems.filter(isChatAttended);
  const scopeItems=queueView==="attended"?attendedItems:activeItems;
  const summary=chatdeskSummary(sectorItems,queueClock),unassignedWaiting=humanWaitingChats(sectorItems,queueClock).filter(item=>!item.chat.assignee?.trim()).length;
  const waiting=activeItems.filter(item=>!item.optOut&&chatQueuePriority(item,queueClock).waiting).length;
  const unread=activeItems.filter(chatUnread).length;
  const pinned=activeItems.filter(item=>Boolean(item.pinnedAt)).length;
  const ordered=orderBy==="priority"?sortChatQueue(scopeItems,queueClock):[...scopeItems].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  const visible=ordered.sort(comparePinnedChats).filter(item=>(operationalStep==="all"||chatOperationalStep(item,queueClock)===operationalStep)&&(queueView!=="mine"||item.assignee===operator)&&matchesInboxQuickView(queueView==="mine"||queueView==="attended"?"all":queueView,{waiting:!item.optOut&&chatQueuePriority(item,queueClock).waiting,unread:chatUnread(item),pinned:Boolean(item.pinnedAt)})&&([item.directoryCustomerName,item.name,item.phone].some(value=>value?.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")))||item.messages.some(m=>[m.text,m.mediaFileName,m.mediaKind].some(value=>value?.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))))));
  return <section className={styles.channel} aria-label={"WhatsApp "+channel} data-conversation-open={Boolean(selected)}>
    <header className={styles.header}><div className={styles.channelIdentity}><span className={styles.channelIcon}><MessageSquare size={22}/></span><div><h3>{channelName.replace(/\s*[•·]\s*\(\d{2}\).*$/,"")}</h3><p>{connection?.accountNumber?`${formatWhatsAppNumber(connection.accountNumber)} · ${profile?.department||"Geral"}`:connection?.state==="open"?"Número não confirmado":"Consultando este número"}</p></div></div><span className={styles.status} data-open={connection?.state==="open"}>{connection?.state==="open"?"Conectado":connection?.state==="connecting"?"Aguardando pareamento":connection?.configured===false?"Servidor indisponível":connection?"Desconectado":"Consultando"}</span><details className={styles.channelCommands}><summary aria-label="Conta e conexão" title="Conta e conexão"><Settings2 size={15}/><span>Conta e conexão</span></summary><div className={styles.headerActions}><small>Atendimento manual neste número. Mensagens e arquivos são enviados apenas pela conta selecionada.</small><button type="button" disabled={busy} onClick={()=>void refresh().catch(()=>setNotice("Não foi possível atualizar."))}><RefreshCw size={15}/> Atualizar</button>{admin&&profile&&<button type="button" disabled={busy} onClick={()=>setEditProfile(profile)}><Settings2 size={15}/> Configurar</button>}{admin&&<button className={styles.primaryAction} type="button" disabled={busy||connection?.configured===false} onClick={()=>void pair()}><Plug size={15}/> {connection?.state==="open"?"Verificar recebimento":"Conectar número"}</button>}</div>{admin&&profile&&<details className={styles.notice}><summary>ProAR IA · {profile.assistantPilot?"Piloto configurado":"Somente assistida"}</summary><p>O piloto é isolado pelo número real e funciona apenas com o contato de teste da empresa. A ativação operacional precisa estar autorizada no servidor. Quando a empresa habilitar o catálogo e a agenda, o piloto poderá consultar preços e oferecer horários reais. A OS exige confirmação expressa. Não envia cobranças.</p>{profile.assistantPilot?<><small>Conta vinculada: {formatWhatsAppNumber(profile.assistantPilot.accountNumber)}</small><button type="button" disabled={busy} onClick={()=>void savePilot(false)}>Pausar piloto deste número</button></>:<button type="button" disabled={busy||!connection?.accountNumber} onClick={()=>void savePilot(true)}>Configurar piloto restrito</button>}</details>}</details></header>
    {editProfile&&<div className={styles.pair}><label>Nome do canal<input value={editProfile.name} maxLength={60} onChange={event=>setEditProfile({...editProfile,name:event.target.value})}/></label><label>Departamento para novas conversas<select value={editProfile.department} onChange={event=>setEditProfile({...editProfile,department:event.target.value as ChannelProfile["department"]})}>{["Geral","Comercial","Financeiro","Técnico","PMOC"].map(value=><option key={value}>{value}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void saveProfile()}>Salvar configuração</button><button type="button" disabled={busy} onClick={()=>setEditProfile(null)}>Cancelar</button></div>}

    {connection?.qr&&<div className={styles.pair}><p>Abra WhatsApp → Aparelhos conectados → Conectar aparelho.</p>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={connection.qr} width={240} height={240} alt={"QR Code do WhatsApp "+channel}/></div>}
    {connection?.review&&connection.review.count>0&&<details className={`${styles.notice} ${styles.compactNotice}`}><summary>{connection.review.count}{connection.review.partial?"+":""} mensagens para conferir origem</summary><p role="status">Mensagens preservadas para conferência de origem deste número. Nenhuma foi misturada com outro contato.</p></details>}
    {notice&&<details className={`${styles.notice} ${styles.compactNotice}`}><summary title={notice}><span role="status">{notice}</span></summary><p>{notice}</p></details>}
    <div className={styles.workspace} data-selected={Boolean(selected)} data-extra-thread-open={Boolean(selected)} data-context-open={Boolean(thread&&selected&&(showCustomer||showActions))}>
      <aside className={styles.queue} aria-label={"Caixa de entrada do WhatsApp "+channel}><div className={styles.queueControls} data-mobile-queue-controls><InboxQueueTitle className={styles.queueHeading} count={visible.length} scope={(connection?.accountNumber?formatWhatsAppNumber(connection.accountNumber):"Número de origem não confirmado")+` · ${items.length} carregadas${nextOffset!==null?" (fila parcial)":""}`} open={lookupOpen} openLabel="Abrir por número" buttonText="Nova" onOpen={()=>{setLookupOpen(v=>!v);setLookupNotice("");}}/>{lookupOpen&&<form className={styles.lookupForm} onSubmit={lookupConversation}><label>Abrir conversa existente por telefone<input type="tel" inputMode="tel" autoComplete="off" maxLength={22} value={lookupNumber} onChange={event=>{setLookupNumber(event.target.value);setLookupNotice("");}} placeholder="(17) 99999-9999" required/></label><button type="submit" disabled={lookupBusy||!lookupNumber.trim()}>{lookupBusy?"Consultando…":"Localizar conversa"}</button><small>Localiza somente atendimentos já recebidos neste número. Não cria nem envia mensagens.</small>{lookupNotice&&<p role="alert">{lookupNotice}</p>}</form>}<InboxQueueSearch className={styles.search} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar conversa" aria-label="Buscar conversa neste número"/><InboxQuickFilters ariaLabel="Filtros rápidos deste número" onSelect={setQueueView} filters={[
        {key:"all",label:"Todas",count:activeItems.length,pressed:queueView==="all"&&operationalStep==="all"},
        {key:"mine",label:"Minhas",count:activeItems.filter(item=>item.assignee===operator).length,pressed:queueView==="mine"},
        {key:"waiting",label:"Aguardando",count:waiting,tone:"waiting",pressed:queueView==="waiting"},
        {key:"unread",label:"Não lidas",count:unread,tone:"unread",pressed:queueView==="unread"},
        {key:"pinned",label:"Fixadas",count:pinned,tone:"pinned",pressed:queueView==="pinned"}
      ]}/><InboxAttendedFilter count={attendedItems.length} active={queueView==="attended"} onToggle={()=>setQueueView(queueView==="attended"?"all":"attended")}/><InboxQueueSettings sector={sectorFilter} sectors={readSectors} onSector={value=>setSectorFilter(value as ChatSector|"Todos")} order={orderBy} onOrder={setOrderBy} sectorLabel="Filtrar setor deste número" step={operationalStep} stepCounts={operationalStepCounts(activeItems,queueClock)} onStep={value=>{setQueueViewState("all");setOperationalStep(value);}} orderLabel="Ordenar conversas deste número"/></div><div className={styles.queueList}>
        {visible.map(item=>{const pending=!item.optOut&&chatQueuePriority(item,queueClock).waiting;return <div className={styles.contactRow} key={item.phone}><button className={styles.contactCard} type="button" disabled={busy} data-pending={pending} data-unread={chatUnread(item)} aria-current={selected===item.phone?"true":undefined} onClick={()=>{if(selected===item.phone)return;setThread(null);setSelected(item.phone);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setNotice("");}}><span className={styles.contactAvatar}>{contactInitials(displayChatContactName(item))}</span><span className={styles.contactContent}><span className={styles.contactTitle}><strong data-proar-client-name="" title={item.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(item)}</strong><time>{shortTime(item.updatedAt)}</time></span><small>{formatWhatsAppNumber(item.phone)}</small><span className={styles.preview}>{previewMessage(item.messages.at(-1))}</span><span className={styles.contactMeta}>{hasLegacyWhatsAppHistory(item)&&<small data-origin-review="true" title="Mensagens antigas sem comprovação do número de origem.">Conferir origem</small>}{(draftStore[draftKey(item.phone)]?.reply||draftStore[draftKey(item.phone)]?.note)&&<small data-draft="true">Rascunho</small>}{(()=>{const level=chatServiceLevel(item,queueClock,serviceLevel,settings?.businessHours);const label=serviceLevelLabel(level);return label?<small data-sla={level.state}>{label}</small>:null;})()}<InboxOperationalBadge step={chatOperationalStep(item,queueClock)}/>{item.pinnedAt&&<small>📌 Fixada</small>}{chatUnread(item)&&<small>Não lida</small>}{pending?<span className={styles.pending}><Clock3 size={11}/> Aguardando</span>:<small>{item.stage}</small>}</span></span></button>{canCompleteRow(item)&&<InboxRowComplete name={displayChatContactName(item)} attended={isChatAttended(item)} busy={rowCompleting===item.phone} disabled={busy} onClick={()=>void completeRow(item)}/>}</div>;})}
        {!visible.length&&<p>{!connection?"Carregando conversas…":queueView!=="all"||sectorFilter!=="Todos"||search.trim()||operationalStep!=="all"?"Nenhuma conversa no filtro atual.":"Nenhuma conversa encontrada neste número."}</p>}{nextOffset!==null&&<button type="button" disabled={busy} onClick={()=>void more()}>Carregar mais</button>}
      </div></aside>
      <main className={styles.thread}>
        {thread?.chat.phone===selected&&selected?<><header><div className={styles.threadIdentity}><button className={styles.backButton} type="button" disabled={busy} onClick={()=>{setSelected("");setThread(null);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");}} aria-label="Voltar à lista"><ArrowLeft size={17}/></button><span className={styles.contactAvatar}>{contactInitials(displayChatContactName(thread.chat))}</span><div><strong data-proar-client-name="">{displayChatContactName(thread.chat)}</strong>{thread.chat.directoryCustomerName&&<small title="Nome interno; titular ainda precisa ser confirmado">Cadastro localizado pelo telefone</small>}<small className={styles.threadPhone}>{formatWhatsAppNumber(thread.chat.phone)} · {thread.chat.sector}</small><small className={styles.threadState}>{isChatAttended(thread.chat)?"Atendido":thread.chat.stage} · {thread.chat.assignee||"Sem responsável"}</small><small className={styles.threadMobileAccount}>{channelName.replace(/\s*[•·]\s*\(\d{2}\).*$/,"")} · {connection?.accountNumber?formatWhatsAppNumber(connection.accountNumber):"Número não confirmado"}</small></div><span className={styles.channelTag}><MessageSquare size={12}/> {channelName}</span></div><InboundCustomerBadge compact chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber||undefined}/><div className={styles.threadActions}><button type="button" aria-label="Ficha do cliente" title="Ficha do cliente" disabled={!connection?.accountNumber} aria-expanded={showCustomer} onClick={()=>{setShowActions(false);setShowCustomer(value=>!value);}}><PanelRight size={18} aria-hidden="true"/><span>Ficha do cliente</span></button><button type="button" className={styles.claimButton} disabled={busy||!thread.canManage} onClick={()=>void workflow("claim")}>Assumir</button><button type="button" data-inbox-attended-action aria-label={isChatAttended(thread.chat)?"Reabrir atendimento":"Marcar como atendido"} disabled={busy||!thread.canManage||(!admin&&!!thread.chat.assignee&&thread.chat.assignee!==operator)} onClick={()=>void workflow(isChatAttended(thread.chat)?"reopenAttended":"markAttended",{inboundId:latestChatInbound(thread.chat)?.id||""})}>{isChatAttended(thread.chat)?<RotateCcw size={18} aria-hidden="true"/>:<Check size={19} aria-hidden="true"/>}<span>{isChatAttended(thread.chat)?"Reabrir":"Marcar como atendido"}</span></button><button type="button" aria-label="Mais ações" title="Mais ações" aria-expanded={showActions} onClick={()=>{setShowCustomer(false);setShowActions(value=>!value);}}><EllipsisVertical size={20}/><span>Mais ações{threadQuery.trim()?" · busca ativa":""}</span></button></div></header>{hasLegacyWhatsAppHistory(thread.chat)&&<><div className={styles.legacyWarning}><small>Histórico antigo: origem não confirmada. Confira o número antes de enviar.</small>{admin&&<details><summary>Conferir origem</summary><LegacyGroupAudit key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} channel={channel}/></details>}</div></>}<div className={styles.messages} role="log">{thread.chat.messages.filter(message=>(message.direction==="in"||message.direction==="out"||message.direction==="note"||message.direction==="event")&&(!threadQuery.trim()||[message.text,message.mediaFileName,message.mediaKind].some(value=>value?.toLocaleLowerCase("pt-BR").includes(threadQuery.trim().toLocaleLowerCase("pt-BR"))))).map((message,index,shown)=><Fragment key={message.direction+":"+message.id}>{dayKey(message.at)&&dayKey(message.at)!==dayKey(shown[index-1]?.at||"")&&<div className={styles.dayDivider}>{dayKey(message.at)}</div>}<article data-direction={message.direction} data-message-kind={messageVisualKind(message)}><small className={styles.messageOrigin}><span>{messageVisualLabel(message)}</span>{message.direction==="in"?thread.chat.name:message.actor&&message.actor!=="local-assistant"?message.actor:null}</small>{!(message.mediaKind==="áudio"&&message.text==="Mensagem sem texto. Consulte o anexo no WhatsApp.")&&<p>{message.text}</p>}{(message.direction==="in"||message.direction==="out")&&!message.origin?.accountNumber&&<small>Origem histórica não confirmada</small>}<WhatsAppAttachment key={companyId+":"+channel+":"+thread.chat.phone+":"+message.direction+":"+message.id} companyId={companyId} channel={channel} phone={thread.chat.phone} message={message}/><small>{new Date(message.at).toLocaleString("pt-BR")} {message.direction==="out"&&(message.deliveryStatus||message.status||"")}{message.direction==="note"?" • Nota interna":message.direction==="event"?" • Registro interno":""}</small>{message.replyToId&&<small>Citação: {thread.chat.messages.find(m=>m.id===message.replyToId||m.providerMessageId===message.replyToId)?.text.slice(0,160)||"Mensagem original fora do histórico"}</small>}<WhatsAppMessageActions key={companyId+":"+channel+":"+thread.chat.phone+":"+message.direction+":"+message.id} message={message} quickActions={["in","out"].includes(message.direction)?<> {(message.direction==="in"||message.direction==="out")&&<button type="button" onClick={()=>void navigator.clipboard.writeText(message.text).then(()=>setNotice("Mensagem copiada.")).catch(()=>setNotice("Não foi possível copiar a mensagem."))}>Copiar texto</button>}{(message.direction==="in"||message.direction==="out")&&!message.hiddenLocally&&message.remoteAction?.action!=="deleteEveryone"&&!message.mediaKind&&message.text!=="Mensagem sem texto. Consulte o anexo no WhatsApp."&&thread.canReply&&(!message.status||message.status==="accepted")&&<button type="button" onClick={()=>{setNote(false);setReplyQuote({id:message.id,direction:message.direction as "in"|"out",text:message.text});}}>Responder citando</button>} </>:undefined} companyId={companyId} phone={thread.chat.phone} channel={channel} canManage={thread.canManage} forwardTargets={items.filter(c=>c.phone!==selected&&!c.optOut&&(admin||!c.assignee)).map(c=>({phone:c.phone,name:c.name}))} onForward={(target,content)=>{if(messageDraft.trim()||noteDraft.trim()){setNotice("Salve ou limpe o rascunho atual antes de mudar de conversa.");return;}if(!draftKey(target)||draftStore[draftKey(target)]?.reply.trim()){setNotice("O destinatário já tem um rascunho. Confira antes de encaminhar.");return;}patchFor(target,previous=>changeExtraDraftText(changeExtraDraftQuote(previous,null),"reply",content));setThread(null);setSelected(target);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setNotice("Encaminhamento preparado. Confira o destinatário antes de enviar.");}} onChanged={()=>{void loadThread(selected).catch(()=>{});void refresh().catch(()=>{});}}/></article></Fragment>)}</div>
        
        <div className={styles.composer} data-mode={note?"note":"message"}><div role="group" aria-label="Modo de atendimento"><button type="button" aria-label="Mensagem ao cliente" aria-pressed={!note} disabled={busy} onClick={()=>{setNote(false);}}><MessageSquare size={16}/><span>Mensagem ao cliente</span></button><button type="button" aria-label="Nota interna" aria-pressed={note} disabled={busy||!thread.canManage} onClick={()=>{setNote(true);}}><StickyNote size={16}/><span>Nota interna</span></button></div><div className={styles.composeUtility}>{!note&&<AttendanceCopilot key={JSON.stringify([companyId,operator,channel,connection?.accountNumber,selected])} chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber} onActions={thread.canManage?()=>{setShowCustomer(false);setShowActions(true);const panel=document.getElementById("proar-ia-erp-"+channel) as HTMLDetailsElement|null;if(panel){panel.open=true;}}:undefined} canDraft={!busy&&thread.canReply&&connection?.state==="open"&&Boolean(draftKey(selected))&&!thread.chat.optOut} onDraft={value=>setMessageDraft(previous=>previous.trim()?previous+"\n\n"+value:value)}/>} {!note&&quickReplies.length>0&&<details className={styles.quickReplies}><summary>Respostas rápidas</summary><div>{quickReplies.map(reply=><button key={reply.shortcut} type="button" title={reply.text} disabled={busy||!thread.canReply||!draftKey(selected)} onClick={()=>{const filled=fillQuickReply(reply.text,{name:thread.chat.name,companyName:settings?.companyName,orderId:thread.chat.orderId,agentName});setMessageDraft(previous=>previous.trim()?previous+"\n\n"+filled:filled);}}>{reply.shortcut}</button>)}</div><small>O texto é preparado para revisão; nada é enviado automaticamente.</small></details>}{!note&&<div className={styles.composerTools}><MediaUpload key={companyId+":"+channel+":"+selected} companyId={companyId} phone={selected} channel={channel} accountNumber={connection?.accountNumber} legacy={hasLegacyWhatsAppHistory(thread.chat)} disabled={busy||!thread.canReply||connection?.state!=="open"||!connection.accountNumber} onSent={()=>{void loadThread(selected).catch(()=>{});void refresh().catch(()=>{});}}/>{thread.canReply&&<WhatsAppShareDraft key={companyId+":"+channel+":"+selected} disabled={busy||draft.length>2600||!connection?.accountNumber} onDraft={value=>{setMessageDraft(previous=>previous.trim()?previous+"\n\n"+value:value);}}/>}</div>}</div>{!note&&replyQuote&&<blockquote><small>Respondendo a uma mensagem</small><p>{replyQuote.text.slice(0,220)}</p><button type="button" onClick={()=>{setReplyQuote(null);}}>Cancelar citação</button></blockquote>}<textarea aria-label={"Mensagem pelo WhatsApp "+channel} value={draft} maxLength={3000} disabled={busy||!draftKey(selected)||(note?!thread.canManage:!thread.canReply||connection?.state!=="open"||!connection.accountNumber)} onChange={event=>{setDraft(event.target.value);}} placeholder={note?"Observação privada da equipe":thread.canReply?"Responder pelo mesmo número…":"Resposta indisponível"}/><button type="button" aria-label={note?"Salvar nota":"Enviar"} disabled={busy||!draft.trim()||(!note&&unfilledFields.length>0)||(note?!thread.canManage:!thread.canReply||connection?.state!=="open"||!connection.accountNumber)} onClick={()=>void send()}><Send size={19}/><span>{note?"Salvar nota":"Enviar"}</span></button>{!note&&unfilledFields.length>0&&<small role="status">Complete antes de enviar: {unfilledFields.map(key=>`{{${key}}}`).join(", ")}</small>}<small className={styles.sendIdentity}>{draft.trim()&&"Rascunho guardado nesta sessão · "}{note?"Nota interna · não vai ao WhatsApp":`De ${formatWhatsAppNumber(connection?.accountNumber)} · Para +${selected}`}</small></div></>:<div className={styles.empty}>{selected&&<button className={styles.backButton} type="button" onClick={()=>{setSelected("");setThread(null);}}><ArrowLeft size={16}/> Voltar à lista</button>}<span className={styles.emptyIcon}><MessageSquare size={32}/></span><h3>{selected?"Carregando conversa…":"Selecione uma conversa"}</h3><p>{selected?"Consultando o histórico deste atendimento.":"Escolha um atendimento na coluna ao lado para visualizar o histórico e responder pelo número correto."}</p>{!selected&&connection&&<InboxLoadedSummary waiting={summary.waiting} unassigned={summary.unassigned} unassignedWaiting={unassignedWaiting} today={summary.today} unread={unread} partial={nextOffset!==null}/>}<span className={styles.emptyHint}><ShieldCheck size={15}/> Histórico exclusivo de {channelName}</span></div>}
      </main>
      {thread?.chat.phone===selected&&selected&&<aside hidden={!showCustomer&&!showActions} className={styles.contextDrawer} aria-label="Contexto da conversa" onKeyDown={event=>{if(event.key==="Escape"){setShowCustomer(false);setShowActions(false);}}}>
        <header><strong>{showCustomer?"Ficha do cliente":"Mais ações"}</strong><button type="button" aria-label="Fechar contexto da conversa" onClick={()=>{setShowCustomer(false);setShowActions(false);}}><X size={18}/></button></header>
        {showCustomer&&<div className={styles.customerPanel}><ChatdeskCustomerContext key={companyId+":"+channel+":"+selected} companyId={companyId} phone={selected} onAction={()=>{setShowCustomer(false);setShowActions(true);}}/></div>}
        <div hidden={!showActions} className={styles.drawerActions}><div className={styles.actionGrid}><button type="button" className={styles.mobileClaim} disabled={busy||!thread.canManage} onClick={()=>void workflow("claim")}><UserRoundCheck size={16}/> Assumir atendimento</button>{thread.canMarkAnswered&&<button type="button" disabled={busy} onClick={()=>void workflow("markAnswered",{inboundId:thread.chat.messages.findLast(message=>message.direction==="in")?.id})}>Marcar como respondida</button>}<button type="button" disabled={busy||!thread.canManage} onClick={()=>void workflow(thread.chat.pinnedAt?"unpinChat":"pinChat")}>{thread.chat.pinnedAt?"Desafixar":"📌 Fixar"}</button><button type="button" disabled={busy||!thread.canManage} onClick={()=>void workflow(chatUnread(thread.chat)?"readChat":"unreadChat",{inboundId:thread.chat.messages.findLast(m=>m.direction==="in")?.id})}>{chatUnread(thread.chat)?"Marcar lida":"Marcar não lida"}</button><select aria-label="Etapa" value={thread.chat.stage} disabled={busy||!thread.canManage} onChange={event=>void workflow("stage",{stage:event.target.value})}>{["Novo contato","Em atendimento","Orçamento","Aguardando cliente","Concluído"].map(value=><option key={value}>{value}</option>)}</select><select aria-label="Transferir setor" title="Após transferir, consulte o setor na fila deste número, se seu perfil tiver acesso." value="" disabled={busy||!thread.canManage} onChange={event=>{if(event.target.value)void workflow("transfer",{sector:event.target.value});}}><option value="">Transferir setor</option>{chatSectors.map(value=><option key={value}>{value}</option>)}</select></div><label className={styles.search}><Search size={16}/><input aria-label="Buscar nesta conversa" placeholder="Buscar nesta conversa" value={threadQuery} onChange={event=>setThreadQuery(event.target.value)}/></label><div className={styles.nestedTools}><WhatsAppHistory key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} channel={channel}/><LinkedEmailHistory key={JSON.stringify([companyId,operator,channel,connection?.accountNumber,selected,thread.chat.messages.findLast(m=>m.direction==="in")?.id,thread.chat.messages.findLast(m=>m.direction==="in")?.origin?.instance])} companyId={companyId} phone={selected} channel={channel} accountNumber={connection?.accountNumber} eventId={thread.chat.messages.findLast(m=>m.direction==="in")?.id} canWrite={thread.canReply&&!thread.chat.optOut}/><details className={styles.moreActions} key={JSON.stringify([companyId,channel,connection?.accountNumber,selected])}><summary><Bot size={14}/> ProAR IA {profile?.assistantPilot?"piloto":"assistida"}</summary><AttendanceSupervision key={JSON.stringify([companyId,channel,connection?.accountNumber,thread.chat.phone])} chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber} admin={admin} onChanged={()=>{void loadThread(selected);void refresh();}}/><small>{profile?.assistantPilot?"O piloto responde apenas ao contato de teste com origem comprovada.":"Use as sugestões de resposta; este número não envia respostas autônomas."}</small>{admin&&profile?.assistantPilot&&selected===settings?.botTestPhone&&thread.canManage&&<button type="button" disabled={busy||!connection?.accountNumber} onClick={()=>void workflow("bot",{paused:!thread.chat.botPaused,expectedAccountNumber:connection?.accountNumber})}>{thread.chat.botPaused?"Liberar piloto neste atendimento":"Pausar IA neste atendimento"}</button>}</details>{thread.canManage&&connection?.accountNumber&&<details id={"proar-ia-erp-"+channel} className={styles.moreActions} key={"erp:"+selected}><summary><Settings2 size={14}/> Ações no ERP</summary><p>Confira o cadastro de +{thread.chat.phone} antes de registrar operações. A confirmação pelo WhatsApp permanece separada neste canal.</p><div className={styles.erpShortcuts}><Link href="/?tab=orcamento" target="_blank" rel="noopener noreferrer">Orçamentos</Link><Link href="/?tab=financeiro" target="_blank" rel="noopener noreferrer">Financeiro</Link></div><ChatdeskSystemActions key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} name={thread.chat.name} intake={thread.chat.intake} allowWhatsAppConfirmation={false}/></details>}</div></div>
      </aside>}
    </div><small className={styles.footnote}><ShieldCheck size={13}/> Atendimento manual · Mensagens e arquivos enviados exclusivamente pelo número selecionado.</small>
  </section>;
}
export function AdditionalWhatsAppInbox({companyId,accounts,onAccountsChanged,initialChannel="all",defaultAccountNumber,admin,onMain,compact=false,initialWaiting=false,operator,agentName,writeSectors,draftStore,setDraftStore,settings,serviceLevel}:Props){
  const [channel,setChannel]=useState<AdditionalWhatsAppChannel|"all">(initialChannel);
  const [initialPhone,setInitialPhone]=useState("");
  const [profiles,setProfiles]=useState<Partial<Record<AdditionalWhatsAppChannel,ChannelProfile>>>({});
  const updateProfile=useCallback((profile:ChannelProfile)=>setProfiles(previous=>({...previous,[profile.channelId]:profile})),[]);
  useEffect(()=>{
    const controller=new AbortController();
    for(const item of channels)void fetch("/api/whatsapp/channels/"+item+"?profile=1",{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}}).then(async response=>{if(!response.ok)return;const data=await response.json() as {profile:ChannelProfile};if(!controller.signal.aborted)updateProfile(data.profile);}).catch(()=>{});
    return()=>controller.abort();
  },[companyId,updateProfile]);
  const label=(channelId:string)=>{const account=accounts.find(a=>a.channel===channelId);const number=formatWhatsAppNumber(account?.accountNumber);return account?.accountNumber?(account.label?account.label+" · ":"")+number:"Canal "+(channelId==="principal"?"1":channelId)+" · "+number;};
  const [renameAccount,setRenameAccount]=useState(""),[renameLabel,setRenameLabel]=useState(""),[renameStatus,setRenameStatus]=useState(""),[renameBusy,setRenameBusy]=useState(false),[makeDefault,setMakeDefault]=useState(false);
  const saveAccountLabel=async()=>{if(renameBusy||!renameLabel.trim()||!renameAccount)return;setRenameBusy(true);setRenameStatus("");
    try{const res=await fetch("/api/atendimento/whatsapp-contas",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({accountNumber:renameAccount,label:renameLabel,makeDefault})});const data=await res.json();if(!res.ok||!data.saved)throw Error(data.error||"Falha ao salvar");setRenameStatus(makeDefault?"Caixa principal definida com sucesso.":"Identificação salva com sucesso.");setMakeDefault(false);onAccountsChanged();}catch(error){setRenameStatus(error instanceof Error?error.message:"Falha ao salvar.");}finally{setRenameBusy(false);}};

  const open=(row:MultiWhatsAppRow)=>{if(row.channel==="principal"){onMain(row.chat.phone);return;}setInitialPhone(row.chat.phone);setChannel(row.channel);};
  return <div className={styles.root} data-compact={compact}><div hidden={compact} className={styles.channelNav} role="group" aria-label="Selecionar número de WhatsApp"><button type="button" aria-pressed={channel==="all"} onClick={()=>{setInitialPhone("");setChannel("all");}}><Inbox size={16}/> Ver todos (consulta)</button><button type="button" data-channel="principal" onClick={()=>onMain()}><MessageSquare size={15}/> {label("principal")}</button>{channels.map(item=><button type="button" key={item} data-channel={item} aria-pressed={item===channel} onClick={()=>{setInitialPhone("");setChannel(item);}}><MessageSquare size={15}/>{!accounts.find(a=>a.channel===item)?.label&&profiles[item]?.name&&profiles[item]?.name!=="WhatsApp "+item?profiles[item]?.name.replace(/\s*•\s*\(\d{2}\).*$/,"")+" · ":""}{label(item)}</button>)}</div>{admin&&!compact&&<details className={styles.notice}><summary>Identificar números pelo nome</summary><div className={styles.pair}><label>Número confirmado<select value={renameAccount} onChange={e=>{setRenameAccount(e.target.value);setRenameLabel(accounts.find(a=>a.accountNumber===e.target.value)?.label||"");setRenameStatus("");setMakeDefault(false);}}><option value="">Selecione</option>{accounts.filter(a=>a.accountNumber).map(a=><option key={a.accountNumber} value={a.accountNumber}>{formatWhatsAppNumber(a.accountNumber)}{a.accountNumber===defaultAccountNumber?" · Caixa principal":""}</option>)}</select></label><label>Nome de exibição<input value={renameLabel} onChange={e=>setRenameLabel(e.target.value)} maxLength={40} placeholder="Geral ou Comercial"/></label><label><input type="checkbox" checked={makeDefault} onChange={e=>setMakeDefault(e.target.checked)}/> Usar este número como caixa principal</label><button type="button" disabled={renameBusy||!renameAccount||!renameLabel.trim()} onClick={()=>void saveAccountLabel()}>Salvar identificação</button>{renameStatus&&<p role="status">{renameStatus}</p>}<small>Muda somente identificação e navegação da caixa principal. Não troca pareamentos nem históricos.</small></div></details>}{channel==="all"?<UnifiedWhatsAppQueue companyId={companyId} labels={{principal:label("principal"),"2":label("2"),"3":label("3"),"4":label("4")}} onOpen={open}/>:<ChannelInbox key={companyId+":"+channel+":"+initialPhone} companyId={companyId} admin={admin} channel={channel} initialPhone={initialPhone} initialWaiting={initialWaiting} onProfile={updateProfile} operator={operator} agentName={agentName} writeSectors={writeSectors} draftStore={draftStore} setDraftStore={setDraftStore} settings={settings} serviceLevel={serviceLevel}/>}</div>;
}
