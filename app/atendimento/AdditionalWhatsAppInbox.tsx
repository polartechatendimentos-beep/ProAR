"use client";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import {normalizeWhatsAppPhone} from "@/lib/chatdesk-phone";
import {ChatdeskSystemActions} from "@/components/ChatdeskSystemActions";
import Link from "next/link";
import {messageVisualKind,messageVisualLabel} from "@/lib/chatdesk-message-visual";
import {inboxSearchMatches,inboxTimestamp,inboxMessageStatus} from "@/lib/chatdesk-inbox-presentation";
import {matchesInboxQuickView} from "@/lib/chatdesk-work-filter";
import {LegacyGroupAudit} from "./LegacyGroupAudit";
import {additionalReplyOriginState,hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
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
import {MessageSquare,Plug,RefreshCw,Send,Search,Settings2,Clock3,Inbox,ArrowLeft,ShieldCheck,Bot,X} from "lucide-react";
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
import {InboxQueueTitle,InboxQueueSearch,InboxQuickFilters,InboxQueueSettings,InboxLoadedSummary} from "./ChannelInboxControls";
import {readInboxWindow} from "@/lib/whatsapp-inbox-window";
import type {MultiWhatsAppRow} from "@/lib/whatsapp-multi-inbox";

const channels=["2","3","4"] as const;
const contactInitials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>word[0]?.toUpperCase()).join("")||"?";
const previewMessage=(message?:ChatConversation["messages"][number])=>message?.mediaKind?`${message.mediaKind.slice(0,1).toUpperCase()+message.mediaKind.slice(1)}${message.mediaFileName?" · "+message.mediaFileName:""}`:message?.text==="Mensagem sem texto. Consulte o anexo no WhatsApp."?"Anexo no WhatsApp · tipo não identificado":message?.text||"Sem mensagens";
const dayKey=(value:string)=>{const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"";};
const shortTime=(value:string)=>{const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";};
type Connection={review?:{count:number;partial:boolean}|null;accountNumber?:string;verifiedInstance?:string;configured:boolean;state:"open"|"connecting"|"close";exists?:boolean;qr?:string};
type Page={items:ChatConversation[];hasMore:boolean;nextOffset:number;visibleSectors?:ChatSector[]};
type Thread={chat:ChatConversation;canReply:boolean;canManage:boolean;canMarkAnswered:boolean};
type DraftProps={operator:string;agentName:string;draftStore:ExtraDraftStore;setDraftStore:Dispatch<SetStateAction<ExtraDraftStore>>;settings?:LocalChatSettings;serviceLevel:ServiceLevelSettings};
type Props=DraftProps&{initialWaiting?:boolean;compact?:boolean;companyId:string;accounts:{channel:string;accountNumber?:string;conflict?:boolean;label?:string}[];onAccountsChanged:()=>void;initialChannel?:AdditionalWhatsAppChannel|"all";defaultAccountNumber?:string;admin:boolean;onMain:(phone?:string)=>void};
function ChannelInbox({companyId,admin,channel,onProfile,initialPhone,initialWaiting=false,operator,agentName,draftStore,setDraftStore,settings,serviceLevel}:DraftProps&{companyId:string;admin:boolean;channel:AdditionalWhatsAppChannel;onProfile:(profile:ChannelProfile)=>void;initialPhone:string;initialWaiting?:boolean}){
  const [profile,setProfile]=useState<ChannelProfile|null>(null);
  const [editProfile,setEditProfile]=useState<ChannelProfile|null>(null);
  const [queueView,setQueueView]=useState<"all"|"waiting"|"unread"|"pinned"|"mine">(initialWaiting?"waiting":"all");
  useEffect(()=>{if(initialWaiting)setQueueView("waiting");},[initialWaiting]);
  const [connection,setConnection]=useState<Connection|null>(null);
  const [items,setItems]=useState<ChatConversation[]>([]);
  const [nextOffset,setNextOffset]=useState<number|null>(null);
  const [selected,setSelectedValue]=useState(initialPhone);
  const selectedRef=useRef(initialPhone),threadRequest=useRef(0),selectionGeneration=useRef(0);
  const [threadError,setThreadError]=useState("");
  const [queueReady,setQueueReady]=useState(false),[queueError,setQueueError]=useState(""),[connectionError,setConnectionError]=useState("");
  const queueRequest=useRef(0),queueWindow=useRef(0),queueInFlight=useRef(0);
  const setSelected=useCallback((phone:string)=>{if(selectedRef.current!==phone){selectionGeneration.current++;selectedRef.current=phone;threadRequest.current++;setThreadError("");setSelectedValue(phone);}},[]);
  const [thread,setThread]=useState<Thread|null>(null);
  const replyOriginState=thread?additionalReplyOriginState(thread.chat,channel,connection):"unconfirmed";
  const canReply=Boolean(thread?.canReply&&(replyOriginState==="verified"||replyOriginState==="legacy"));
  const [note,setNote]=useState(false);
  const [threadQuery,setThreadQuery]=useState("");
  const draftKey=(phone:string)=>replyOriginState==="mismatch"||replyOriginState==="unconfirmed"? "":extraDraftKey(companyId,operator,channel,connection?.accountNumber,phone);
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
  const lock=useRef(false);
  const endpoint="/api/whatsapp/channels/"+channel;
  const request=useCallback(async <T,>(query="",body?:object,signal?:AbortSignal):Promise<T>=>{
    const response=await fetch(endpoint+query,{method:body?"POST":"GET",cache:"no-store",signal:body?signal:signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000),headers:{"X-Proar-Company-ID":companyId,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Canal indisponível.");
    return data as T;
  },[endpoint,companyId]);
  async function lookupConversation(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lookupRef.current||busy)return;
    let phone:string;try{phone=normalizeWhatsAppPhone(lookupNumber);}catch(error){setLookupNotice(error instanceof Error?error.message:"Informe o número com DDD.");return;}
    const controller=new AbortController(),generation=selectionGeneration.current;lookupRef.current=controller;setLookupBusy(true);setLookupNotice("");
    try{
      const result=await request<Thread>("?phone="+encodeURIComponent(phone),undefined,controller.signal);
      if(controller.signal.aborted||generation!==selectionGeneration.current)return;
      if(result.chat.companyId!==companyId||result.chat.channelId!==channel||result.chat.phone!==phone)throw new Error("Conversa não confirmada neste número.");
      if(!result.chat.messages.some(m=>m.direction==="in"))throw new Error("Não há mensagem recebida deste contato neste canal.");
      setThread(result);setSelected(phone);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setLookupOpen(false);setLookupNumber("");setNotice("");
    }catch(error){if(!controller.signal.aborted)setLookupNotice(error instanceof Error?error.message:"Não foi possível localizar a conversa neste canal.");}
    finally{if(lookupRef.current===controller){lookupRef.current=null;if(!controller.signal.aborted)setLookupBusy(false);}}
  }
  const refresh=useCallback(async(signal?:AbortSignal,throughOffset=queueWindow.current)=>{
    const run=++queueRequest.current;
    queueWindow.current=Math.max(queueWindow.current,throughOffset);
    queueInFlight.current++;
    const stillCurrent=()=>!signal?.aborted&&run===queueRequest.current;
    try{
      await Promise.all([
        readInboxWindow(offset=>request<Page>("?offset="+offset,undefined,signal),queueWindow.current,item=>item.companyId===companyId&&item.channelId===channel).then(page=>{
          if(!stillCurrent())return;
          const allowed=chatSectors.filter(sector=>Array.isArray(page.visibleSectors)?page.visibleSectors.includes(sector):page.items.some(item=>item.sector===sector));
          setReadSectors(allowed);setSectorFilter(current=>current==="Todos"||allowed.includes(current)?current:"Todos");
          setItems(page.items);setNextOffset(page.hasMore?page.nextOffset:null);queueWindow.current=page.throughOffset;setQueueReady(true);setQueueError("");
        }).catch(()=>{
          if(!stillCurrent())return;
          setItems([]);setNextOffset(null);setReadSectors([]);setQueueReady(false);setQueueError("Não foi possível consultar esta fila. Tente novamente.");
        }),
        request<Connection>("?connection=1",undefined,signal).then(status=>{
          if(!stillCurrent())return;
          setConnection(previous=>({...status,qr:status.state==="connecting"?previous?.qr:undefined}));setConnectionError("");
        }).catch(()=>{
          if(!stillCurrent())return;
          setConnection(null);setConnectionError("Não foi possível confirmar a conexão. Envio desabilitado.");
        }),
      ]);
    }finally{queueInFlight.current--;}
  },[request,companyId,channel]);
  useEffect(()=>{
    const controller=new AbortController();
    const update=()=>{if(queueInFlight.current)return;void refresh(controller.signal).catch(()=>{if(!controller.signal.aborted)setNotice("Não foi possível atualizar o canal. Confira a conexão.");});};
    update();
    void request<{profile:ChannelProfile}>("?profile=1",undefined,controller.signal).then(data=>{if(!controller.signal.aborted){setProfile(data.profile);onProfile(data.profile);}}).catch(()=>{if(!controller.signal.aborted)setNotice("Não foi possível consultar a configuração do canal.");});
    const timer=window.setInterval(update,15000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[refresh,request,onProfile]);
  const loadThread=useCallback(async(phone:string,signal?:AbortSignal)=>{
    if(!phone||selectedRef.current!==phone)return;
    const run=++threadRequest.current;
    try{
      const result=await request<Thread>("?phone="+encodeURIComponent(phone),undefined,signal);
      if(result.chat.companyId!==companyId||result.chat.channelId!==channel||result.chat.phone!==phone)throw new Error("Conversa de outro número recusada.");
      if(!signal?.aborted&&run===threadRequest.current&&selectedRef.current===phone){
        setThread(previous=>previous&&JSON.stringify(previous)===JSON.stringify(result)?previous:result);setThreadError("");
      }
    }catch{
      if(!signal?.aborted&&run===threadRequest.current&&selectedRef.current===phone){
        setThread(null);setThreadError("Não foi possível consultar esta conversa.");
      }
    }
  },[request,companyId,channel]);
  useEffect(()=>{
    if(!selected)return;
    const controller=new AbortController();
    const update=()=>void loadThread(selected,controller.signal);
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
    try{const status=await request<Connection>("",{action:"pair"});setConnection(status);setNotice(status.state==="open"?"Recebimento configurado. Conferindo o número conectado.":"Leia o QR Code com um número empresarial diferente do principal.");if(status.state==="open")await refresh();}
    catch(error){setNotice(error instanceof Error?error.message:"Falha ao preparar o canal.");}
    finally{lock.current=false;setBusy(false);}
  };
  const send=async()=>{
    if(lock.current||(!note&&unfilledFields.length>0)||!draftKey(selected)||!draft.trim()||!selected||thread?.chat.phone!==selected||(note?!thread.canManage:!canReply||connection?.state!=="open"||!connection.accountNumber))return;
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
    try{await refresh(undefined,nextOffset);}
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
    lock.current=true;setBusy(true);setNotice("");
    try{await request("",{action,phone:selected,requestId:crypto.randomUUID(),...extra});await loadThread(selected);await refresh();setNotice("Atendimento atualizado.");}
    catch(error){setNotice(error instanceof Error?error.message:"Não foi possível atualizar.");}finally{lock.current=false;setBusy(false);}
  };
  const channelName=profile?.name||"WhatsApp "+channel;
  const sectorItems=sectorFilter==="Todos"?items:items.filter(item=>item.sector===sectorFilter);
  const waiting=sectorItems.filter(item=>!item.optOut&&chatQueuePriority(item,Date.now()).waiting).length;
  const unread=sectorItems.filter(chatUnread).length;
  const loadedSummary=chatdeskSummary(items,Date.now());
  const loadedUnassignedWaiting=humanWaitingChats(items,Date.now()).filter(({chat})=>!chat.assignee?.trim()).length;
  const pinned=sectorItems.filter(item=>Boolean(item.pinnedAt)).length;
  const ordered=orderBy==="priority"?sortChatQueue(sectorItems,Date.now()):[...sectorItems].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  const visible=ordered.sort(comparePinnedChats).filter(item=>(queueView!=="mine"||item.assignee===operator)&&matchesInboxQuickView(queueView==="mine"?"all":queueView,{waiting:!item.optOut&&chatQueuePriority(item,Date.now()).waiting,unread:chatUnread(item),pinned:Boolean(item.pinnedAt)})&&(inboxSearchMatches(search,[item.directoryCustomerName,item.name,item.phone,item.orderId],item.phone)||item.messages.some(m=>inboxSearchMatches(search,[m.text,m.mediaFileName,m.mediaKind]))));
  return <section className={styles.channel} aria-label={"WhatsApp "+channel}>
    <header className={styles.header}><div className={styles.channelIdentity}><span className={styles.channelIcon}><MessageSquare size={22}/></span><div><h3>{channelName.replace(/\s*[•·]\s*\(\d{2}\).*$/,"")}</h3><p>{connection?.accountNumber?`${formatWhatsAppNumber(connection.accountNumber)} · ${profile?.department||"Geral"}`:connection?.state==="open"?"Número não confirmado":"Consultando este número"}</p></div></div><span className={styles.status} data-open={connection?.state==="open"&&Boolean(connection.accountNumber&&connection.verifiedInstance)}>{connection?.state==="open"?(connection.accountNumber&&connection.verifiedInstance?"Conectado":"Conectado · origem a conferir"):connection?.state==="connecting"?"Aguardando pareamento":connection?.configured===false?"Servidor indisponível":connection?"Desconectado":"Consultando"}</span><details className={styles.channelCommands}><summary><Settings2 size={15}/> Conta e conexão</summary><div className={styles.headerActions}><button type="button" disabled={busy} onClick={()=>void refresh().catch(()=>setNotice("Não foi possível atualizar."))}><RefreshCw size={15}/> Atualizar</button>{admin&&profile&&<button type="button" disabled={busy} onClick={()=>setEditProfile(profile)}><Settings2 size={15}/> Configurar</button>}{admin&&<button className={styles.primaryAction} type="button" disabled={busy||connection?.configured===false} onClick={()=>void pair()}><Plug size={15}/> {connection?.state==="open"?"Verificar recebimento":"Conectar número"}</button>}</div>{admin&&profile&&<details className={styles.notice}><summary>ProAR IA · {profile.assistantPilot?"Piloto configurado":"Somente assistida"}</summary><p>O piloto é isolado pelo número real e funciona apenas com o contato de teste da empresa. A ativação operacional precisa estar autorizada no servidor. Quando a empresa habilitar o catálogo e a agenda, o piloto poderá consultar preços e oferecer horários reais. A OS exige confirmação expressa. Não envia cobranças.</p>{profile.assistantPilot?<><small>Conta vinculada: {formatWhatsAppNumber(profile.assistantPilot.accountNumber)}</small><button type="button" disabled={busy} onClick={()=>void savePilot(false)}>Pausar piloto deste número</button></>:<button type="button" disabled={busy||!connection?.accountNumber} onClick={()=>void savePilot(true)}>Configurar piloto restrito</button>}</details>}</details></header>
    {editProfile&&<div className={styles.pair}><label>Nome do canal<input value={editProfile.name} maxLength={60} onChange={event=>setEditProfile({...editProfile,name:event.target.value})}/></label><label>Departamento para novas conversas<select value={editProfile.department} onChange={event=>setEditProfile({...editProfile,department:event.target.value as ChannelProfile["department"]})}>{["Geral","Comercial","Financeiro","Técnico","PMOC"].map(value=><option key={value}>{value}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void saveProfile()}>Salvar configuração</button><button type="button" disabled={busy} onClick={()=>setEditProfile(null)}>Cancelar</button></div>}

    {connection?.qr&&<div className={styles.pair}><p>Abra WhatsApp → Aparelhos conectados → Conectar aparelho.</p>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={connection.qr} width={240} height={240} alt={"QR Code do WhatsApp "+channel}/></div>}
    {connectionError&&<p className={styles.notice} role="alert">{connectionError}</p>}{connection?.review&&connection.review.count>0&&<p className={styles.notice} role="status">{connection.review.count}{connection.review.partial?"+":""} mensagem(ns) preservada(s) para conferência de origem deste número. Nenhuma foi misturada com outro contato.</p>}
    {notice&&<p className={styles.notice} role="status">{notice}</p>}
    <div className={styles.workspace} data-selected={Boolean(selected)} data-extra-thread-open={Boolean(selected)} data-context-open={Boolean(thread&&selected&&(showCustomer||showActions))}>
      <aside className={styles.queue} aria-label={"Caixa de entrada do WhatsApp "+channel}><InboxQueueTitle className={styles.queueHeading} count={visible.length} scope={(connection?.accountNumber?formatWhatsAppNumber(connection.accountNumber):"Número de origem não confirmado")+` · ${items.length} carregadas${nextOffset!==null?" (fila parcial)":""}`} open={lookupOpen} openLabel="Abrir por número" onOpen={()=>{if(lookupOpen){lookupRef.current?.abort();lookupRef.current=null;setLookupBusy(false);}setLookupOpen(v=>!v);setLookupNotice("");}}/>{lookupOpen&&<form className={styles.lookupForm} onSubmit={lookupConversation}><label>Abrir conversa existente por telefone<input type="tel" inputMode="tel" autoComplete="off" maxLength={22} value={lookupNumber} onChange={event=>{setLookupNumber(event.target.value);setLookupNotice("");}} placeholder="(17) 99999-9999" required/></label><button type="submit" disabled={lookupBusy||!lookupNumber.trim()}>{lookupBusy?"Consultando…":"Localizar conversa"}</button><small>Localiza somente atendimentos já recebidos neste número. Não cria nem envia mensagens.</small>{lookupNotice&&<p role="alert">{lookupNotice}</p>}</form>}<InboxQueueSearch className={styles.search} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Buscar cliente, mensagem ou anexo" aria-label="Buscar conversa neste número"/><InboxQuickFilters ariaLabel="Filtros rápidos deste número" onSelect={setQueueView} filters={[
        {key:"all",label:"Todas",count:sectorItems.length,pressed:queueView==="all"},
        {key:"mine",label:"Minhas",count:sectorItems.filter(item=>item.assignee===operator).length,pressed:queueView==="mine"},
        {key:"waiting",label:"Aguardando",count:waiting,tone:"waiting",pressed:queueView==="waiting"},
        {key:"unread",label:"Não lidas",count:unread,tone:"unread",pressed:queueView==="unread"},
        {key:"pinned",label:"Fixadas",count:pinned,tone:"pinned",pressed:queueView==="pinned"}
      ]}/><InboxQueueSettings sector={sectorFilter} sectors={readSectors} onSector={value=>setSectorFilter(value as ChatSector|"Todos")} order={orderBy} onOrder={setOrderBy} sectorLabel="Filtrar setor deste número" orderLabel="Ordenar conversas deste número"/>
        {visible.map(item=>{const pending=!item.optOut&&chatQueuePriority(item,Date.now()).waiting;return <button className={styles.contactCard} type="button" key={item.phone} disabled={busy||lookupBusy} data-pending={pending} data-unread={chatUnread(item)} aria-current={selected===item.phone?"true":undefined} onClick={()=>{if(selected===item.phone)return;setThread(null);setSelected(item.phone);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setNotice("");}}><span className={styles.contactAvatar}>{contactInitials(displayChatContactName(item))}</span><span className={styles.contactContent}><span className={styles.contactTitle}><strong data-proar-client-name="" title={item.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(item)}</strong><time>{shortTime(item.updatedAt)}</time></span><small>{formatWhatsAppNumber(item.phone)}</small><span className={styles.preview}>{previewMessage(item.messages.at(-1))}</span><span className={styles.contactMeta}>{hasLegacyWhatsAppHistory(item)&&<small data-origin-review="true" title="Mensagens antigas sem comprovação do número de origem.">Conferir origem</small>}{(draftStore[draftKey(item.phone)]?.reply||draftStore[draftKey(item.phone)]?.note)&&<small data-draft="true">Rascunho</small>}{(()=>{const level=chatServiceLevel(item,Date.now(),serviceLevel,settings?.businessHours);const label=serviceLevelLabel(level);return label?<small data-sla={level.state}>{label}</small>:null;})()}{item.pinnedAt&&<small>📌 Fixada</small>}{chatUnread(item)&&<small>Não lida</small>}{pending?<span className={styles.pending}><Clock3 size={11}/> Aguardando</span>:<small>{item.stage}</small>}</span></span></button>;})}
        {queueError?<div className={styles.notice} role="alert"><p>{queueError}</p><button type="button" onClick={()=>void refresh()}>Tentar novamente</button></div>:!visible.length&&<p>{!queueReady?"Carregando conversas…":queueView!=="all"||sectorFilter!=="Todos"||search.trim()?"Nenhuma conversa no filtro atual.":"Nenhuma conversa encontrada neste número."}</p>}{nextOffset!==null&&<button type="button" disabled={busy} onClick={()=>void more()}>Carregar mais</button>}
      </aside>
      <main className={styles.thread}>
        {thread?.chat.phone===selected&&selected?<><header><div className={styles.threadIdentity}><button className={styles.backButton} type="button" disabled={busy} onClick={()=>{setSelected("");setThread(null);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");}} aria-label="Voltar à lista"><ArrowLeft size={17}/></button><span className={styles.contactAvatar}>{contactInitials(displayChatContactName(thread.chat))}</span><div><strong data-proar-client-name="">{displayChatContactName(thread.chat)}</strong>{thread.chat.directoryCustomerName&&<small title="Nome interno; titular ainda precisa ser confirmado">Cadastro localizado pelo telefone</small>}<small>{formatWhatsAppNumber(thread.chat.phone)} · {thread.chat.sector}</small><small>{thread.chat.stage} · {thread.chat.assignee||"Sem responsável"}</small></div><span className={styles.channelTag}><MessageSquare size={12}/> {channelName}</span></div><InboundCustomerBadge compact chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber||undefined}/><div className={styles.threadActions}><button type="button" disabled={!connection?.accountNumber} aria-expanded={showCustomer} onClick={()=>{setShowActions(false);setShowCustomer(value=>!value);}}>Ficha do cliente</button><button type="button" disabled={busy||!thread.canManage} onClick={()=>void workflow("claim")}>Assumir</button>{thread.canMarkAnswered&&<button type="button" disabled={busy} onClick={()=>void workflow("markAnswered",{inboundId:thread.chat.messages.findLast(message=>message.direction==="in")?.id})}>Marcar respondida</button>}<button type="button" aria-expanded={showActions} onClick={()=>{setShowCustomer(false);setShowActions(value=>!value);}}><Settings2 size={14}/> Mais ações{threadQuery.trim()?" · busca ativa":""}</button></div></header>{hasLegacyWhatsAppHistory(thread.chat)&&<><div className={styles.legacyWarning}><small>Histórico antigo: origem não confirmada. Confira o número antes de enviar.</small>{admin&&<details><summary>Conferir origem</summary><LegacyGroupAudit key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} channel={channel}/></details>}</div></>}<div className={styles.messages} role="log">{thread.chat.messages.filter(message=>(message.direction==="in"||message.direction==="out"||message.direction==="note"||message.direction==="event")&&(!threadQuery.trim()||inboxSearchMatches(threadQuery,[message.text,message.mediaFileName,message.mediaKind]))).map((message,index,shown)=><Fragment key={message.direction+":"+message.id}>{dayKey(message.at)&&dayKey(message.at)!==dayKey(shown[index-1]?.at||"")&&<div className={styles.dayDivider}>{dayKey(message.at)}</div>}<article data-direction={message.direction} data-message-kind={messageVisualKind(message)}><small className={styles.messageOrigin}><span>{messageVisualLabel(message)}</span>{message.direction==="in"?thread.chat.name:message.actor&&message.actor!=="local-assistant"?message.actor:null}</small>{!(message.mediaKind==="áudio"&&message.text==="Mensagem sem texto. Consulte o anexo no WhatsApp.")&&<p>{message.text}</p>}{(message.direction==="in"||message.direction==="out")&&!message.origin?.accountNumber&&<small>Origem histórica não confirmada</small>}<WhatsAppAttachment key={companyId+":"+channel+":"+thread.chat.phone+":"+message.direction+":"+message.id} companyId={companyId} channel={channel} phone={thread.chat.phone} message={message}/><small><time dateTime={message.at} title={inboxTimestamp(message.at)}>{inboxTimestamp(message.at,true)}</time>{inboxMessageStatus(message.direction,message.deliveryStatus,message.status)?" • "+inboxMessageStatus(message.direction,message.deliveryStatus,message.status):""}</small>{message.replyToId&&<small>Citação: {thread.chat.messages.find(m=>m.id===message.replyToId||m.providerMessageId===message.replyToId)?.text.slice(0,160)||"Mensagem original fora do histórico"}</small>}<WhatsAppMessageActions key={companyId+":"+channel+":"+thread.chat.phone+":"+message.direction+":"+message.id} message={message} quickActions={["in","out"].includes(message.direction)?<> {(message.direction==="in"||message.direction==="out")&&<button type="button" onClick={()=>void navigator.clipboard.writeText(message.text).then(()=>setNotice("Mensagem copiada.")).catch(()=>setNotice("Não foi possível copiar a mensagem."))}>Copiar texto</button>}{(message.direction==="in"||message.direction==="out")&&!message.hiddenLocally&&message.remoteAction?.action!=="deleteEveryone"&&!message.mediaKind&&message.text!=="Mensagem sem texto. Consulte o anexo no WhatsApp."&&canReply&&(!message.status||message.status==="accepted")&&<button type="button" onClick={()=>{setNote(false);setReplyQuote({id:message.id,direction:message.direction as "in"|"out",text:message.text});}}>Responder citando</button>} </>:undefined} companyId={companyId} phone={thread.chat.phone} channel={channel} canManage={thread.canManage} forwardTargets={items.filter(c=>c.phone!==selected&&!c.optOut&&(admin||!c.assignee)).map(c=>({phone:c.phone,name:c.name}))} onForward={(target,content)=>{if(messageDraft.trim()||noteDraft.trim()){setNotice("Salve ou limpe o rascunho atual antes de mudar de conversa.");return;}if(!draftKey(target)||draftStore[draftKey(target)]?.reply.trim()){setNotice("O destinatário já tem um rascunho. Confira antes de encaminhar.");return;}patchFor(target,previous=>changeExtraDraftText(changeExtraDraftQuote(previous,null),"reply",content));setThread(null);setSelected(target);setNote(false);setShowCustomer(false);setShowActions(false);setThreadQuery("");setNotice("Encaminhamento preparado. Confira o destinatário antes de enviar.");}} onChanged={()=>{void loadThread(selected).catch(()=>{});void refresh().catch(()=>{});}}/></article></Fragment>)}</div>
        
        {replyOriginState==="mismatch"&&<p role="alert" className={styles.legacyWarning}>Este histórico pertence a outro número ou conexão. Envio e rascunhos bloqueados até conferir a origem. As mensagens foram preservadas.</p>}{replyOriginState==="unconfirmed"&&connection?.state==="open"&&<p role="status" className={styles.legacyWarning}>A origem da conexão ainda não foi confirmada. Aguarde a verificação para responder.</p>}<div className={styles.composer} data-mode={note?"note":"message"}><div role="group" aria-label="Modo de atendimento"><button type="button" aria-pressed={!note} disabled={busy} onClick={()=>{setNote(false);}}>Mensagem ao cliente</button><button type="button" aria-pressed={note} disabled={busy||!thread.canManage||!draftKey(selected)} onClick={()=>{setNote(true);}}>Nota interna</button></div><div className={styles.composeUtility}>{!note&&<AttendanceCopilot key={JSON.stringify([companyId,operator,channel,connection?.accountNumber,selected])} chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber} onActions={thread.canManage?()=>{setShowCustomer(false);setShowActions(true);const panel=document.getElementById("proar-ia-erp-"+channel) as HTMLDetailsElement|null;if(panel){panel.open=true;}}:undefined} canDraft={!busy&&canReply&&connection?.state==="open"&&Boolean(draftKey(selected))&&!thread.chat.optOut} onDraft={value=>setMessageDraft(previous=>previous.trim()?previous+"\n\n"+value:value)}/>} {!note&&quickReplies.length>0&&<details className={styles.quickReplies}><summary>Respostas rápidas</summary><div>{quickReplies.map(reply=><button key={reply.shortcut} type="button" title={reply.text} disabled={busy||!canReply||!draftKey(selected)} onClick={()=>{const filled=fillQuickReply(reply.text,{name:thread.chat.name,companyName:settings?.companyName,orderId:thread.chat.orderId,agentName});setMessageDraft(previous=>previous.trim()?previous+"\n\n"+filled:filled);}}>{reply.shortcut}</button>)}</div><small>O texto é preparado para revisão; nada é enviado automaticamente.</small></details>}{!note&&<div className={styles.composerTools}><MediaUpload key={companyId+":"+channel+":"+selected} companyId={companyId} phone={selected} channel={channel} accountNumber={connection?.accountNumber} legacy={hasLegacyWhatsAppHistory(thread.chat)} disabled={busy||!canReply||connection?.state!=="open"||!connection.accountNumber} onSent={()=>{void loadThread(selected).catch(()=>{});void refresh().catch(()=>{});}}/>{canReply&&<WhatsAppShareDraft key={companyId+":"+channel+":"+selected} disabled={busy||draft.length>2600||!connection?.accountNumber} onDraft={value=>{setMessageDraft(previous=>previous.trim()?previous+"\n\n"+value:value);}}/>}</div>}</div>{!note&&replyQuote&&<blockquote><small>Respondendo a uma mensagem</small><p>{replyQuote.text.slice(0,220)}</p><button type="button" onClick={()=>{setReplyQuote(null);}}>Cancelar citação</button></blockquote>}<textarea aria-label={"Mensagem pelo WhatsApp "+channel} value={draft} maxLength={3000} disabled={busy||!draftKey(selected)||(note?!thread.canManage:!canReply||connection?.state!=="open"||!connection.accountNumber)} onChange={event=>{setDraft(event.target.value);}} placeholder={note?"Observação privada da equipe":canReply?"Responder pelo mesmo número…":"Resposta indisponível"}/><button type="button" disabled={busy||!draft.trim()||(!note&&unfilledFields.length>0)||(note?!thread.canManage:!canReply||connection?.state!=="open"||!connection.accountNumber)} onClick={()=>void send()}><Send size={16}/> {note?"Salvar nota":"Enviar"}</button>{!note&&unfilledFields.length>0&&<small role="status">Complete antes de enviar: {unfilledFields.map(key=>`{{${key}}}`).join(", ")}</small>}<small className={styles.sendIdentity}>{draft.trim()&&"Rascunho guardado nesta sessão · "}{note?"Nota interna · não vai ao WhatsApp":`De ${formatWhatsAppNumber(connection?.accountNumber)} · Para +${selected}`}</small></div></>:<div className={styles.empty} role={selected&&threadError?"alert":undefined}>{selected&&<button className={styles.backButton} type="button" onClick={()=>{setSelected("");setThread(null);}}><ArrowLeft size={16}/> Voltar à lista</button>}<span className={styles.emptyIcon}><MessageSquare size={32}/></span><h3>{selected?(threadError?"Conversa indisponível":"Carregando conversa…"):"Selecione uma conversa"}</h3><p>{selected?(threadError||"Consultando o histórico deste atendimento."):"Escolha um atendimento na coluna ao lado para visualizar o histórico e responder pelo número correto."}</p>{selected&&threadError&&<button type="button" onClick={()=>{setThreadError("");void loadThread(selected);}}>Tentar novamente</button>}{!selected&&<InboxLoadedSummary waiting={loadedSummary.waiting} unassigned={loadedSummary.unassigned} unassignedWaiting={loadedUnassignedWaiting} today={loadedSummary.today} unread={items.filter(chatUnread).length}/>}<span className={styles.emptyHint}><ShieldCheck size={15}/> Histórico exclusivo de {channelName}</span></div>}
      </main>
      {thread?.chat.phone===selected&&selected&&<aside hidden={!showCustomer&&!showActions} className={styles.contextDrawer} aria-label="Contexto da conversa" onKeyDown={event=>{if(event.key==="Escape"){setShowCustomer(false);setShowActions(false);}}}>
        <header><strong>{showCustomer?"Ficha do cliente":"Mais ações"}</strong><button type="button" aria-label="Fechar contexto da conversa" onClick={()=>{setShowCustomer(false);setShowActions(false);}}><X size={18}/></button></header>
        {showCustomer&&<div className={styles.customerPanel}><ChatdeskCustomerContext key={companyId+":"+channel+":"+selected} companyId={companyId} phone={selected} onAction={()=>{setShowCustomer(false);setShowActions(true);}}/></div>}
        <div hidden={!showActions} className={styles.drawerActions}><div className={styles.actionGrid}><button type="button" disabled={busy||!thread.canManage} onClick={()=>void workflow(thread.chat.pinnedAt?"unpinChat":"pinChat")}>{thread.chat.pinnedAt?"Desafixar":"📌 Fixar"}</button><button type="button" disabled={busy||!thread.canManage} onClick={()=>void workflow(chatUnread(thread.chat)?"readChat":"unreadChat",{inboundId:thread.chat.messages.findLast(m=>m.direction==="in")?.id})}>{chatUnread(thread.chat)?"Marcar lida":"Marcar não lida"}</button><select aria-label="Etapa" value={thread.chat.stage} disabled={busy||!thread.canManage} onChange={event=>void workflow("stage",{stage:event.target.value})}>{["Novo contato","Em atendimento","Orçamento","Aguardando cliente","Concluído"].map(value=><option key={value}>{value}</option>)}</select><select aria-label="Transferir setor" title="Após transferir, consulte o setor na fila deste número, se seu perfil tiver acesso." value="" disabled={busy||!thread.canManage} onChange={event=>{if(event.target.value)void workflow("transfer",{sector:event.target.value});}}><option value="">Transferir setor</option>{chatSectors.map(value=><option key={value}>{value}</option>)}</select></div><label className={styles.search}><Search size={16}/><input aria-label="Buscar nesta conversa" placeholder="Buscar nesta conversa" value={threadQuery} onChange={event=>setThreadQuery(event.target.value)}/></label><div className={styles.nestedTools}><WhatsAppHistory key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} channel={channel}/><LinkedEmailHistory key={JSON.stringify([companyId,operator,channel,connection?.accountNumber,selected,thread.chat.messages.findLast(m=>m.direction==="in")?.id,thread.chat.messages.findLast(m=>m.direction==="in")?.origin?.instance])} companyId={companyId} phone={selected} channel={channel} accountNumber={connection?.accountNumber} eventId={thread.chat.messages.findLast(m=>m.direction==="in")?.id} canWrite={canReply&&!thread.chat.optOut}/><details className={styles.moreActions} key={JSON.stringify([companyId,channel,connection?.accountNumber,selected])}><summary><Bot size={14}/> ProAR IA {profile?.assistantPilot?"piloto":"assistida"}</summary><AttendanceSupervision key={JSON.stringify([companyId,channel,connection?.accountNumber,thread.chat.phone])} chat={thread.chat} companyId={companyId} channel={channel} accountNumber={connection?.accountNumber} admin={admin} onChanged={()=>{void loadThread(selected);void refresh();}}/><small>{profile?.assistantPilot?"O piloto responde apenas ao contato de teste com origem comprovada.":"Use as sugestões de resposta; este número não envia respostas autônomas."}</small>{admin&&profile?.assistantPilot&&selected===settings?.botTestPhone&&thread.canManage&&<button type="button" disabled={busy||!connection?.accountNumber} onClick={()=>void workflow("bot",{paused:!thread.chat.botPaused,expectedAccountNumber:connection?.accountNumber})}>{thread.chat.botPaused?"Liberar piloto neste atendimento":"Pausar IA neste atendimento"}</button>}</details>{thread.canManage&&connection?.accountNumber&&<details id={"proar-ia-erp-"+channel} className={styles.moreActions} key={"erp:"+selected}><summary><Settings2 size={14}/> Ações no ERP</summary><p>Confira o cadastro de +{thread.chat.phone} antes de registrar operações. A confirmação pelo WhatsApp permanece separada neste canal.</p><div className={styles.erpShortcuts}><Link href="/?tab=orcamento" target="_blank" rel="noopener noreferrer">Orçamentos</Link><Link href="/?tab=financeiro" target="_blank" rel="noopener noreferrer">Financeiro</Link></div><ChatdeskSystemActions key={companyId+":"+channel+":"+thread.chat.phone} companyId={companyId} phone={thread.chat.phone} name={thread.chat.name} intake={thread.chat.intake} allowWhatsAppConfirmation={false}/></details>}</div></div>
      </aside>}
    </div><small className={styles.footnote}><ShieldCheck size={13}/> Atendimento manual · Mensagens e arquivos enviados exclusivamente pelo número selecionado.</small>
  </section>;
}
export function AdditionalWhatsAppInbox({companyId,accounts,onAccountsChanged,initialChannel="all",defaultAccountNumber,admin,onMain,compact=false,initialWaiting=false,operator,agentName,draftStore,setDraftStore,settings,serviceLevel}:Props){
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
  return <div className={styles.root} data-compact={compact}><div hidden={compact} className={styles.channelNav} role="group" aria-label="Selecionar número de WhatsApp"><button type="button" aria-pressed={channel==="all"} onClick={()=>{setInitialPhone("");setChannel("all");}}><Inbox size={16}/> Ver todos (consulta)</button><button type="button" data-channel="principal" onClick={()=>onMain()}><MessageSquare size={15}/> {label("principal")}</button>{channels.map(item=><button type="button" key={item} data-channel={item} aria-pressed={item===channel} onClick={()=>{setInitialPhone("");setChannel(item);}}><MessageSquare size={15}/>{!accounts.find(a=>a.channel===item)?.label&&profiles[item]?.name&&profiles[item]?.name!=="WhatsApp "+item?profiles[item]?.name.replace(/\s*•\s*\(\d{2}\).*$/,"")+" · ":""}{label(item)}</button>)}</div>{admin&&!compact&&<details className={styles.notice}><summary>Identificar números pelo nome</summary><div className={styles.pair}><label>Número confirmado<select value={renameAccount} onChange={e=>{setRenameAccount(e.target.value);setRenameLabel(accounts.find(a=>a.accountNumber===e.target.value)?.label||"");setRenameStatus("");setMakeDefault(false);}}><option value="">Selecione</option>{accounts.filter(a=>a.accountNumber).map(a=><option key={a.accountNumber} value={a.accountNumber}>{formatWhatsAppNumber(a.accountNumber)}{a.accountNumber===defaultAccountNumber?" · Caixa principal":""}</option>)}</select></label><label>Nome de exibição<input value={renameLabel} onChange={e=>setRenameLabel(e.target.value)} maxLength={40} placeholder="Geral ou Comercial"/></label><label><input type="checkbox" checked={makeDefault} onChange={e=>setMakeDefault(e.target.checked)}/> Usar este número como caixa principal</label><button type="button" disabled={renameBusy||!renameAccount||!renameLabel.trim()} onClick={()=>void saveAccountLabel()}>Salvar identificação</button>{renameStatus&&<p role="status">{renameStatus}</p>}<small>Muda somente identificação e navegação da caixa principal. Não troca pareamentos nem históricos.</small></div></details>}{channel==="all"?<UnifiedWhatsAppQueue companyId={companyId} labels={{principal:label("principal"),"2":label("2"),"3":label("3"),"4":label("4")}} onOpen={open}/>:<ChannelInbox key={companyId+":"+channel+":"+initialPhone} companyId={companyId} admin={admin} channel={channel} initialPhone={initialPhone} initialWaiting={initialWaiting} onProfile={updateProfile} operator={operator} agentName={agentName} draftStore={draftStore} setDraftStore={setDraftStore} settings={settings} serviceLevel={serviceLevel}/>}</div>;
}
