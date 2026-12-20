"use client";
import { conversationWindow, restoredThreadScroll } from "../../lib/chatdesk-thread-window";
import { Mail, Plus, PanelRight, Clock3, UsersRound, CalendarDays, ListFilter, Zap, Tag, History, MousePointer2, ArrowRightLeft, Flag, Check } from "lucide-react";
import { InboxAlerts } from "./InboxAlerts";
import { Webmail, type MailRequest, type MailSelection } from "./Webmail";
import { MediaUpload } from "./MediaUpload";
import { complaintDraft, intakeHandoffSummary, transferDraft } from "../../lib/chatdesk-guided-intake";
import { ComplaintClosureForm } from "./ComplaintClosure";
import { SupervisionIndicators } from "./SupervisionIndicators";
import { ComplaintForm } from "./ComplaintRecord";
import { GuidedIntake } from "./GuidedIntake";
import { GroupInbox } from "./GroupInbox";
import { moduleBrandTone } from "@/lib/proar-brand-palette";
import { ProarModuleTitle } from "@/components/ProarModuleTitle";
import { MessageHighlight } from "./MessageHighlight";
import { ReceivedAttachment } from './ReceivedAttachment';
import { inboxView, type InboxChannel, type MailInbox, type MailPreview } from "@/lib/chatdesk-inbox";
import { ChatCrmPipeline } from "./ChatCrmPipeline";
import { CompanyAttendanceProfile } from "./CompanyAttendanceProfile";
import {ChatReplyAssistant} from "@/components/ChatReplyAssistant";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment, type FormEvent } from "react";
import Link from "next/link";
import { matchesWorkFilter, overdueReturn, workFilters, type WorkFilter } from "../../lib/chatdesk-work-filter";
import { conversationMessageText, emptyMessageFilters, hasMessageFilters, matchesConversationSearch, matchesQueuePhone, messageMatches, queueMessageMatch, queueMessagePreview, matchesMessageFilters, matchesMessageSearch, savedAttendanceSearches } from "../../lib/chatdesk-text-search";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, MessageSquare, LayoutGrid, Bell, Bot, Plug, RefreshCw, Inbox, Search, Headphones, Building2, UserRound, ShieldCheck, Send, StickyNote, ChevronRight, Maximize2, Minimize2, Moon, Sun, Workflow, Settings2, CheckCheck } from "lucide-react";
import { ChatdeskCustomerContext, type WaitingAppointment } from "../../components/ChatdeskCustomerContext";
import { ChatdeskAgendaAvailability } from "../../components/ChatdeskAgendaAvailability";
import { ChatdeskSystemActions } from "../../components/ChatdeskSystemActions";
import { WhatsAppWebConnection } from "../../components/WhatsAppWebConnection";
import { ChatAutomationBuilder } from "../../components/ChatAutomationBuilder";
import { complaintPartStates, complaintReminder, openComplaintUpdates, chatSectors, chatStages, localTriage, localOrderDraft, chatQueuePriority, recentChatTransfers, sortChatQueue, activeChatPin, chatSignature, defaultChatQuickReplies, groupQuickRepliesByService, canMarkChatAnswered, canRetryChatMessage, canQuoteCustomerMessage, type ChatActor, type ChatConversation, type LocalChatSettings } from "../../lib/chatdesk-local";
import {documentDispatchHistory, attachmentProviderId, chatAutomationEvidence, chatAutomationHistory, latestChatEvidence, outgoingEvidence} from "../../lib/chatdesk-message-evidence";
import { latestTeamReplyDuringDraft, mentionsMissingAttachment, fillReplyTemplate, missingReplyFields, formatOutgoingReply, clarificationQuestion, quickReplyExcerpt } from "../../lib/chatdesk-composer";
import {chatdeskSummary} from "../../lib/chatdesk-summary";
import {chatWaitingLabel, nextUnansweredChat, unansweredChats, isChatSnoozed, latestChatInbound, isClosingThanks} from "../../lib/chatdesk-next-action";
import { attendanceAvatar, attendanceTone } from "./attendance-visual";
import styles from "./workspace.module.css";
import { BroadcastDraftPanel } from "./BroadcastDraftPanel";
import { ProspectPanel } from "./ProspectPanel";
import { Radar } from "lucide-react";
import { MessageFlowDrafts } from "./MessageFlowDrafts";
import type {MailPalette} from "@/lib/webmail-palette";
import { useAttendancePalette } from "./useAttendancePalette";

type HistoryItem = { status: string; recipient: string; createdAt: string; error?: string };
type TransferInvitation = { id: string; phone: string; from: ChatConversation["sector"]; to: ChatConversation["sector"]; requestedAt: string };
type Queue = { transfers?: TransferInvitation[]; companyId: string; actor: ChatActor; items: ChatConversation[]; hasMore: boolean; nextOffset: number; settings: LocalChatSettings; history: HistoryItem[] };
const tabs = ["Atendimentos", "CRM", "Prospecção IA", "Automações", "Lembretes", "Assistente local", "Ações no sistema", "Conexão"] as const;
const mainTabs = ["Atendimentos", "CRM", "Prospecção IA", "Ações no sistema", "Automações"] as const;
const adminTabs = ["Lembretes", "Assistente local", "Conexão"] as const;
const tabIcons = { Atendimentos: MessageSquare, CRM: LayoutGrid, "Prospecção IA": Radar, Automações: Workflow, Lembretes: Bell, "Assistente local": Bot, "Ações no sistema": Bot, Conexão: Plug };
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase();
const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
function ContactAvatar({ name, stableKey }: { name: string; stableKey: string }) {
  const avatar = attendanceAvatar(name, stableKey);
  return <span className={styles.contactAvatar} data-hue={avatar.hue} aria-hidden="true">{avatar.initials}</span>;
}
const stamp = (value: string) => new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const threadDay = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"long"});
const threadTime = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",timeStyle:"short"});
const threadDate = (at: string, formatter: Intl.DateTimeFormat) => {
  const value = new Date(at);
  return Number.isFinite(value.getTime()) ? formatter.format(value) : "";
};
const deliveryLabel = (value?: string) => value === "delivered" ? "Entrega confirmada pelo WhatsApp"
  : value === "read" ? "Lida no WhatsApp" : value === "failed" ? "Falha informada pelo WhatsApp" : "";
const statusLabel = (value?: string) => value === "accepted" ? "Enviada ao WhatsApp; entrega não confirmada" : value === "processing" ? "Em processamento" : value === "blocked-optout" ? "Bloqueado por pedido do cliente" : value === "disconnected" ? "Desconectado; confira antes de reenviar" : value ? "Sem confirmação; conferir" : "";
function QuickReplyExcerpt({text,disabled,onInsert}:{text:string;disabled:boolean;onInsert:(text:string)=>void}) {
  const [selection,setSelection]=useState("");
  return <div>
    <label>Selecione o trecho no texto abaixo<textarea readOnly value={text} rows={4}
      onSelect={event=>{
        const input=event.currentTarget;
        setSelection(quickReplyExcerpt(text,input.selectionStart,input.selectionEnd));
      }}/></label>
    <button type="button" disabled={disabled||!selection} onClick={()=>onInsert(selection)}>Inserir trecho selecionado</button>
  </div>;
}
function ChatTransferPanel({chat,actor,disabled,onTransfer,now}:{
  chat: ChatConversation; actor: ChatActor; disabled: boolean; now: number;
  onTransfer: (action: "transfer" | "transferBack" | "cancelTransfer", extra: Record<string,unknown>) => void;
}) {
  const [sector,setSector] = useState("");
  const [reason,setReason] = useState("");
  const [summary,setSummary] = useState("");
  const [returnOf,setReturnOf] = useState("");
  const transfers = chat.messages.filter(message=>message.direction==="event" && message.transfer);
  const latest = transfers.at(-1);
  const returnTarget = latest?.transfer?.to===chat.sector ? latest.transfer.from : undefined;
  const busy = disabled || chat.stage==="Concluído" || Boolean(chat.assignee && chat.assignee!==actor.username && !actor.admin);
  const recent = recentChatTransfers(chat,now);
  return <details>
    <summary>Transferência entre setores</summary>
    {chat.pendingTransfer && <div>
      <p role="status">Aguardando aceite de {chat.pendingTransfer.to}. {chat.assignee
        ? `${chat.assignee} continua responsável.` : "A conversa permanece no setor atual."}</p>
      <button type="button" disabled={busy} onClick={()=>onTransfer("cancelTransfer",{transferId:chat.pendingTransfer?.id})}>Cancelar transferência</button>
    </div>}
    {latest?.transfer?.to===chat.sector && <p role="status">{chat.assignee
      ? `Setor de destino com responsável: ${chat.assignee}`
      : "Setor de destino ainda sem responsável"}</p>}
    {actor.admin && recent>=3 && <p role="status">{recent} transferências nas últimas 24 horas.</p>}
    <form onSubmit={event=>{
      event.preventDefault();
      if (busy || chat.pendingTransfer || !sector || !reason.trim() || !summary.trim()) return;
      onTransfer(returnOf?"transferBack":"transfer",{sector,transferReason:reason,transferSummary:summary,returnOf});
    }}>
      <fieldset disabled={busy || Boolean(chat.pendingTransfer)}>
        <label>Setor de destino<select required value={sector} onChange={event=>{setReturnOf("");setSector(event.target.value);}}>
          <option value="">Selecione um setor</option>
          {chatSectors.filter(item=>item!==chat.sector).map(item=><option key={item}>{item}</option>)}
        </select></label>
        <label>Motivo<input required maxLength={160} value={reason} onChange={event=>setReason(event.target.value)}/></label>
        <button type="button" disabled={Boolean(summary.trim()) || !transferDraft(chat.messages,chat.intake)} onClick={()=>setSummary(transferDraft(chat.messages,chat.intake))}>Preparar resumo da conversa</button>
        <label>Resumo para o novo setor<textarea required maxLength={1000} value={summary} onChange={event=>setSummary(event.target.value)}/></label>
        <button type="submit" disabled={!sector || !reason.trim() || !summary.trim()}>{returnOf?"Confirmar devolução":"Transferir atendimento"}</button>
        {returnTarget && latest?.transfer && <button type="button" onClick={()=>{
          setReturnOf(latest.id);setSector(returnTarget);setReason("");setSummary(latest.transfer?.summary || "");
        }}>Preparar devolução para {returnTarget}</button>}
      </fieldset>
    </form>
    <details><summary>Histórico de transferências ({transfers.length})</summary>
      {transfers.length ? <ol className={styles.automationHistory}>{[...transfers].reverse().map(message=><li key={message.id}>
        <strong>{message.transfer?.from} → {message.transfer?.to}</strong>
        <small>{message.actor} · {stamp(message.at)}{message.transfer?.returnOf?" · Devolução":""}</small>
        {message.transfer?.reason && <p>Motivo · {message.transfer.reason}</p>}
        {message.transfer?.summary && <p>{message.transfer.summary}</p>}
      </li>)}</ol> : <p>Nenhuma transferência com registro detalhado.</p>}
    </details>
  </details>;
}
function ShiftHandoffPanel({chat,disabled,onSave}:{chat:ChatConversation;disabled:boolean;onSave:(values:Record<string,unknown>)=>Promise<boolean>}) {
  const [pending,setPending]=useState("");
  const [commitment,setCommitment]=useState("");
  const [due,setDue]=useState("");
  const notes=chat.messages.filter(message=>message.direction==="note" && message.shiftHandoff).slice(-10).reverse();
  return <details>
    <summary>Passagem de turno</summary>
    <form onSubmit={async event=>{
      event.preventDefault();
      if(disabled || pending.trim().length<3) return;
      const timestamp=due ? Date.parse(due) : undefined;
      if(timestamp!==undefined && !Number.isFinite(timestamp)) return;
      if(await onSave({text:pending,commitment,dueAt:timestamp===undefined?undefined:new Date(timestamp).toISOString()})){
        setPending("");setCommitment("");setDue("");
      }
    }}>
      <fieldset disabled={disabled}>
        <label>Pendências<textarea required minLength={3} maxLength={600} value={pending} onChange={event=>setPending(event.target.value)}/></label>
        <label>Compromissos com o cliente<textarea maxLength={600} value={commitment} onChange={event=>{setCommitment(event.target.value);if(!event.target.value.trim())setDue("");}}/></label>
        <label>Prazo do compromisso<input type="datetime-local" disabled={!commitment.trim()} value={due} onChange={event=>setDue(event.target.value)}/></label>
        <button type="submit" disabled={pending.trim().length<3}>Registrar passagem</button>
      </fieldset>
    </form>
    {notes.length>0 && <ol className={styles.automationHistory}>{notes.map(note=><li key={note.id}>
      <strong>{note.actor} · {stamp(note.at)}</strong>
      <p>{note.shiftHandoff?.pending}</p>
      {note.shiftHandoff?.commitment && <p>Compromisso · {note.shiftHandoff.commitment}</p>}
      {note.shiftHandoff?.dueAt && <small>Prazo · {stamp(note.shiftHandoff.dueAt)}</small>}
    </li>)}</ol>}
  </details>;
}
export default function Atendimento() {
  const [waitingAppointment,setWaitingAppointment] = useState<(WaitingAppointment & {companyId:string;phone:string})|null>(null);
  const [tab, setTab] = useState<typeof tabs[number]>("Atendimentos");
  const [webmailOpen, setWebmailOpen] = useState(false);
  const [mailSelection,setMailSelection]=useState<MailSelection|null>(null);
  const [mailPalette,setMailPalette]=useState<MailPalette>({});
  const [fullMailbox,setFullMailbox]=useState(false);
  const [inboxChannel,setInboxChannel]=useState<InboxChannel>("all");
  const [mailInbox,setMailInbox]=useState<MailInbox & {confirmed?:boolean}>({items:[],connected:0,unavailable:0});
  const [mailRequest,setMailRequest]=useState<MailRequest|null>(null);
  const [showNew,setShowNew]=useState(false);
  const mailRequestSequence=useRef(0);
  const updateInbox=useCallback((snapshot:MailInbox)=>setMailInbox({...snapshot,confirmed:true}),[]);
  useEffect(()=>{if(tab!=="Ações no sistema")setWaitingAppointment(null);},[tab]);
  const openMail=(item:MailPreview)=>{setMailRequest({item,requestId:++mailRequestSequence.current});setFullMailbox(false);setTab("Atendimentos");setWebmailOpen(true);};
  const openBox=(full=false)=>{setMailRequest(null);setFullMailbox(full);setTab("Atendimentos");setInboxChannel("email");setWebmailOpen(true);};

  const { darkMode, toggleTheme } = useAttendancePalette();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [selected, setSelected] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [detailView,setDetailView]=useState<"Detalhes"|"Histórico"|"Anotações">("Detalhes");
  const [contextTab,setContextTab]=useState<"Cliente"|"OS e agenda"|"Assistente"|"Tarefa">("Cliente");
  const [mobilePane,setMobilePane]=useState<"fila"|"conversa"|"ficha">("fila");
  const [chat, setChat] = useState<ChatConversation | null>(null);
  const [search, setSearch] = useState("");
  const [savedSearches, setSavedSearches] = useState<{ key: string; terms: string[] }>();
  const [archive, setArchive] = useState<{ key: string; items: (ChatConversation & { searchIdentityMatch?: boolean })[]; nextOffset: number; hasMore: boolean } | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [threadQuery, setThreadQuery] = useState("");
  const [targetKey, setTargetKey] = useState("");
  const [linkedMessage,setLinkedMessage] = useState("");
  const [linkStatus,setLinkStatus] = useState("");
  const linkedMessageFound = Boolean(linkedMessage && chat?.messages.some(item => item.direction+"-"+item.id === linkedMessage));
  const [queueFilters,setQueueFilters] = useState(emptyMessageFilters);
  const queueFilterActive = hasMessageFilters(queueFilters);
  const invalidQueueDates = Boolean(queueFilters.from && queueFilters.to && queueFilters.from > queueFilters.to);
  const [threadVisibility, setThreadVisibility] = useState<"all" | "customer" | "internal">("all");
  const visibleThread = useMemo(() => (chat?.messages || []).filter(item => {
    if (linkedMessage === item.direction + "-" + item.id) return true;
    const internal = item.direction === "note" || item.direction === "event";
    return threadVisibility === "all" || (threadVisibility === "internal" ? internal : !internal);
  }), [chat?.messages, linkedMessage, threadVisibility]);
  const [messageFilters,setMessageFilters] = useState(emptyMessageFilters);
  const invalidDates = Boolean(messageFilters.from && messageFilters.to && messageFilters.from > messageFilters.to);
  const searchingThread = Boolean(threadQuery.trim() || hasMessageFilters(messageFilters));
  const threadHits = useMemo(() => {
    const hits = new Map<string, [number, number][]>();
    if (searchingThread && !invalidDates) for (const item of visibleThread) {
      if (!matchesMessageFilters(item,messageFilters)) continue;
      const ranges = messageMatches(conversationMessageText(item), threadQuery);
      if (ranges.length || matchesMessageSearch(item, threadQuery)) hits.set(item.direction + "-" + item.id, ranges);
    }
    return hits;
  }, [visibleThread, threadQuery, messageFilters, searchingThread, invalidDates]);
  const hitKeys = Array.from(threadHits.keys());
  const activeKey = threadHits.has(targetKey) ? targetKey : hitKeys[0];
  const hitIndex = hitKeys.indexOf(activeKey);
  const scrollMessageKey = linkedMessageFound ? linkedMessage : activeKey;
  const threadScope = JSON.stringify([chat?.companyId, chat?.phone, threadVisibility]);
  const [threadLimit, setThreadLimit] = useState({scope:"", count:50});
  const threadPanel = useRef<HTMLDivElement>(null);
  const threadAnchor = useRef<{scope: string; key: string; top: number} | null>(null);
  const shownCount = threadLimit.scope === threadScope ? threadLimit.count : 50;
  const messageWindow = conversationWindow(visibleThread, shownCount, scrollMessageKey);
  function revealOlderMessages() {
    const panel = threadPanel.current;
    if (!panel || !messageWindow.hidden || threadAnchor.current) return;
    const first = messageWindow.items[0];
    if (!first) return;
    const key = first.direction + "-" + first.id;
    const anchor = document.getElementById("proar-chat-msg-" + key);
    if (anchor) threadAnchor.current = {scope:threadScope, key, top:anchor.getBoundingClientRect().top};
    setThreadLimit({scope:threadScope,count:messageWindow.items.length + 50});
  }
  useLayoutEffect(() => {
    const anchor = threadAnchor.current;
    threadAnchor.current = null;
    const panel = threadPanel.current;
    if (!anchor || !panel || anchor.scope !== threadScope) return;
    const item = document.getElementById("proar-chat-msg-" + anchor.key);
    if (item) panel.scrollTop = restoredThreadScroll(panel.scrollTop, anchor.top, item.getBoundingClientRect().top);
  }, [shownCount, threadScope]);
  const quotedMessages = useMemo(() => {
    const messages = new Map<string, ChatConversation["messages"][number]>();
    for (const message of chat?.messages || []) {
      if (message.direction !== "in" && message.direction !== "out") continue;
      messages.set(message.id,message);
      if (message.providerMessageId) messages.set(message.providerMessageId,message);
    }
    return messages;
  }, [chat?.messages]);
  useEffect(() => {
    if (scrollMessageKey) document.getElementById("proar-chat-msg-" + scrollMessageKey)?.scrollIntoView({block:"nearest"});
  }, [scrollMessageKey, threadQuery, selected, mobilePane, tab]);
  const [newPhone, setNewPhone] = useState("");
  const [startBusy, setStartBusy] = useState(false);
  const [startNotice, setStartNotice] = useState("");
  const [workFilter,setWorkFilter] = useState<WorkFilter>("all");
  const [viewCity, setViewCity] = useState("");
  const [viewSite, setViewSite] = useState("");
  const [viewService, setViewService] = useState("");
  const [sector, setSector] = useState("Todos");
  const [mine, setMine] = useState(false);
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [supervisorOnly,setSupervisorOnly]=useState(false);
  const [responseTime,setResponseTime]=useState(15);
  const [queueClock, setQueueClock] = useState(0);
  const [focused, setFocused] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, { text: string; startedAt: number }>>({});
  const [expandedComposer, setExpandedComposer] = useState(false);
  const [quickReplyQuery, setQuickReplyQuery] = useState("");
  const [quickReplyShortcut, setQuickReplyShortcut] = useState("");
  function updateDraft(phone: string, internal: boolean, update: string | ((previous: string) => string)) {
    if (!phone) return;
    const key = phone + (internal ? ":note" : ":reply");
    const startedAt = Date.now();
    setDrafts(previous => {
      const before = previous[key]?.text ?? "";
      const after = (typeof update === "function" ? update(before) : update).slice(0, 3000);
      if (before === after) return previous;
      const next = {...previous};
      if (after) next[key] = { text: after, startedAt: previous[key]?.startedAt ?? startedAt };
      else delete next[key];
      return next;
    });
  }
  const [snoozeDue, setSnoozeDue] = useState("");
  const [pinDue, setPinDue] = useState("");
  const [pinReason, setPinReason] = useState("");
  const [followUpDue,setFollowUpDue]=useState("");
  const [followUpNote,setFollowUpNote]=useState("");
  const [followUpOwner,setFollowUpOwner]=useState("self");
  const [followUpSource,setFollowUpSource]=useState("");
  const [noteReply,setNoteReply]=useState<{phone:string;companyId:string;id:string}|null>(null);
  const [note, setNote] = useState(false);
  const [quote, setQuote] = useState<{ companyId: string; phone: string; id: string } | null>(null);
  const quotedCustomerMessage = quote && chat && quote.companyId === chat.companyId && quote.phone === chat.phone
    ? chat.messages.find(message => message.id === quote.id && canQuoteCustomerMessage(message))
    : undefined;
  const activeDraft = drafts[selected + (note ? ":note" : ":reply")];
  const text = activeDraft?.text ?? "";
  const setText = (update: string | ((previous: string) => string)) => updateDraft(selected,note,update);
  const [busy, setBusy] = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);
  const dismissRun = useRef<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [mediaSelection,setMediaSelection]=useState<{id:string;phone:string}|null>(null);
  const [mediaResult,setMediaResult]=useState<{id:string;phone:string;text:string}|null>(null);
  const [signedOut,setSignedOut]=useState(false);
  const [accessDenied,setAccessDenied]=useState(false);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<LocalChatSettings | null>(null);
  const [orderId, setOrderId] = useState("");
  const [historyFilter, setHistoryFilter] = useState("");
  const [historyDate, setHistoryDate] = useState("");
  const [consentReason, setConsentReason] = useState("");
  const queueScope = useRef("");
  const viewGeneration = useRef(0);
  const queueRequest = useRef(0);
  const selection = useRef("");
  const queueSearch = useRef<HTMLInputElement>(null);
  const queuePanel = useRef<HTMLDivElement>(null);
  const queuePosition = useRef({panel:0, viewport:0});
  const queueFocusRequested = useRef(false);
  function preserveQueuePosition() {
    if (!queuePanel.current || mobilePane !== "fila") return;
    queuePosition.current = {panel:queuePanel.current.scrollTop, viewport:window.scrollY};
  }
  function focusQueueSearch() {
    queueFocusRequested.current = true;
    setMobilePane("fila");
    if (queueSearch.current?.getClientRects().length) {
      queueSearch.current.focus();
      queueFocusRequested.current = false;
    }
  }
  useEffect(() => {
    if (tab !== "Atendimentos" || mobilePane !== "fila") return;
    const frame = window.requestAnimationFrame(() => {
      const panel = queuePanel.current;
      if (!panel) return;
      panel.scrollTop = queuePosition.current.panel;
      // On narrow screens the queue scrolls with the document.
      if (window.matchMedia("(max-width: 700px)").matches) {
        window.scrollTo({top:queuePosition.current.viewport, behavior:"instant"});
      }
      if (queueFocusRequested.current) {
        queueSearch.current?.focus();
        queueFocusRequested.current = false;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab,mobilePane,webmailOpen]);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const companyId = queue?.companyId || "";
  const requestHeaders = useCallback((): Record<string, string> => companyId ? { "X-Proar-Company-ID": companyId } : {}, [companyId]);
  const resetQueueView = useCallback(() => {
    viewGeneration.current++;
    queuePosition.current = {panel:0, viewport:0};
    queueFocusRequested.current = false;
    selection.current=""; pending.current=null;
    setLinkedMessage(""); setLinkStatus("");
    setWebmailOpen(false);
    setInboxChannel("all");
    setFullMailbox(false);
    setMailRequest(null);
    setMailSelection(null);
    setMailPalette({});
    setMailInbox({items:[],connected:0,unavailable:0});
    setQuickReplyQuery("");setQuickReplyShortcut("");
    setSelected(""); setChat(null); setQueue(null); setSnoozeDue(""); setSettings(null);
    setFollowUpSource("");setFollowUpNote("");setFollowUpDue("");setFollowUpOwner("self");setNoteReply(null);
    setDrafts({}); setExpandedComposer(false); setQuickReplyQuery(""); setFeedback(""); setStartNotice(""); setNewPhone(""); setSearch(""); setArchive(null); setArchiveBusy(false);
    dismissRun.current=null; setDismissBusy(false); setBusy(false); setStartBusy(false); setNote(false); setConsentReason(""); setOrderId(""); setMediaSelection(null); setMediaResult(null);
    setHistoryFilter(""); setHistoryDate(""); setMine(false); setWaitingOnly(false); setSupervisorOnly(false);
    setWebmailOpen(false);setInboxChannel("all");setMailRequest(null);setMailSelection(null);setMailPalette({});setShowNew(false);setViewCity("");setViewSite("");setViewService("");setMailInbox({items:[],connected:0,unavailable:0});setSector("Todos");setWorkFilter("all");setQueueFilters(emptyMessageFilters); setTab("Atendimentos"); setMobilePane("fila"); setFocused(false);
  },[]);
  const olderQueuePending = useRef(false);
  const [olderQueueBusy, setOlderQueueBusy] = useState(false);
  const loadQueue = useCallback(async (offset = 0) => {
    const run=++queueRequest.current;
    try {
      const response = await fetch(`/api/atendimento?offset=${offset}`, { cache: "no-store", headers: requestHeaders() });
      if (run!==queueRequest.current) return;
      if (response.status===401 || response.status===403) {
        const denied=response.status===403;
        const error=denied?await response.json().catch(()=>null) as {error?:string}|null:null;
        if (run!==queueRequest.current) return;
        queueScope.current="";
        resetQueueView();
        setLoadError(denied?(error?.error || "Este perfil não tem acesso à central de atendimento da empresa."):"");
        setSignedOut(!denied);
        setAccessDenied(denied);
        return;
      }
      const data: Queue & { error?: string } = await response.json();
      if (run!==queueRequest.current) return;
      if (!response.ok) throw new Error(data.error || "Central indisponível.");
      const nextScope=JSON.stringify([data.companyId,data.actor.username,data.actor.admin,data.actor.sectors,data.actor.writeSectors]);
      const switched=Boolean(queueScope.current && queueScope.current!==nextScope);
      if (switched) {
        resetQueueView();
        if(new URLSearchParams(window.location.hash.slice(1)).has("contato")) window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
      }
      queueScope.current=nextScope;
      setSignedOut(false); setAccessDenied(false);
      setQueue(previous => {
        if (switched || !previous) return data;
        const cached = new Map(previous.items.map(item=>[item.phone,item]));
        const fresh = data.items.map(item => {
          const old = cached.get(item.phone);
          return old && old.sector === item.sector && old.revision > item.revision ? old : item;
        });
        const transfers = offset
          ? [...new Map([...(previous.transfers ?? []),...(data.transfers ?? [])].map(item=>[item.id,item])).values()]
          : data.transfers;
        return {...data,transfers,items:offset ? [...new Map([...previous.items,...fresh].map(item=>[item.phone,item])).values()] : fresh};
      });
      setSettings(previous => previous || data.settings);
      setQueueClock(Date.now());
      setLoadError("");
    } catch (error) {
      if (run===queueRequest.current) setLoadError(error instanceof Error ? error.message : "Falha ao carregar.");
    } finally {
      if (run===queueRequest.current) setLoading(false);
    }
  }, [requestHeaders,resetQueueView]);
  async function loadOlderQueue() {
    if (!queue?.hasMore || olderQueuePending.current || loading || busy) return;
    olderQueuePending.current = true;
    setOlderQueueBusy(true);
    try { await loadQueue(queue.nextOffset); }
    finally {
      olderQueuePending.current = false;
      setOlderQueueBusy(false);
    }
  }
  const loadChat = useCallback(async (phone: string) => {
    if (!phone) return;
    const scope=viewGeneration.current;
    try {
      const response = await fetch(`/api/atendimento?phone=${encodeURIComponent(phone)}`, { cache: "no-store", headers: requestHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Atendimento indisponível.");
      if (scope===viewGeneration.current && selection.current === phone) setChat(previous => previous?.phone === phone && previous.revision > data.chat.revision ? previous : data.chat);
    } catch (error) { if (scope===viewGeneration.current && selection.current === phone) { setChat(null); setFeedback(error instanceof Error ? error.message : "Falha ao carregar."); } }
  }, [requestHeaders]);
  // Initial synchronization with server data; state updates follow the HTTP response.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if(!signedOut&&!accessDenied) void loadQueue(); }, [loadQueue,signedOut,accessDenied]);
  function selectConversation(phone: string, query = "", messageKey = "", filters = emptyMessageFilters) { setDetailView("Detalhes");setContextTab("Cliente"); setFollowUpSource("");setFollowUpNote("");setFollowUpDue("");setFollowUpOwner("self");setNoteReply(null);setWebmailOpen(false); preserveQueuePosition(); setLinkedMessage(""); setLinkStatus(""); setMessageFilters(filters); setThreadVisibility("all"); setThreadQuery(query); setTargetKey(messageKey); selection.current = phone; setSelected(phone); setMobilePane(phone?"conversa":"fila"); setFeedback(""); setOrderId(""); setSnoozeDue(""); setPinDue(""); setPinReason(""); setNote(false); setExpandedComposer(false); setChat(null); setQuickReplyQuery(""); setConsentReason(""); pending.current = null; if (phone) void loadChat(phone); }
  useEffect(()=>{
    if(!companyId)return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const phone = params.get("contato");
    if (!phone || !/^55[1-9]\d{9,10}$/.test(phone)) return;
    const messageKey = params.get("mensagem") || "";
    setLinkedMessage(messageKey.length <= 512 && /^(in|out|note|event)-[\s\S]+$/.test(messageKey) ? messageKey : "");
    selection.current=phone;
    setSelected(phone);
    setMobilePane("conversa");
    void loadChat(phone);
  },[loadChat,companyId]);
  useEffect(() => {
    if(signedOut || accessDenied) return;
    const timer = window.setInterval(() => { setQueueClock(Date.now()); if (document.visibilityState === "visible") { void loadQueue(); if (selected) void loadChat(selected); } }, 15000);
    return () => window.clearInterval(timer);
  }, [loadQueue, loadChat, selected, signedOut, accessDenied]);
  const viewKey = queue ? "proar:attendance-view:" + JSON.stringify([queue.companyId, queue.actor.username]) : "";
  const viewActive = Boolean(viewCity || viewSite || viewService);
  const archiveKey = JSON.stringify([queue?.companyId, queue?.actor.username, queue?.actor.sectors, search, queueFilters]);
  const archivePage = archive?.key === archiveKey ? archive : null;
  const savedSearchKey = queue ? "proar:attendance-searches:" + JSON.stringify([queue.companyId, queue.actor.username]) : "";
  const savedTerms = savedSearches?.key === savedSearchKey ? savedSearches.terms : [];
  useEffect(() => {
    if (!savedSearchKey) { setSavedSearches(undefined); return; }
    try {
      setSavedSearches({ key: savedSearchKey, terms: savedAttendanceSearches(JSON.parse(localStorage.getItem(savedSearchKey) || "[]")) });
    } catch { setSavedSearches({ key: savedSearchKey, terms: [] }); }
  }, [savedSearchKey]);

  function updateSavedSearch(term: string, remove = false) {
    if (!savedSearchKey || !term.trim()) return;
    const remaining = savedTerms.filter(saved => normalizeSearch(saved) !== normalizeSearch(term));
    const terms = savedAttendanceSearches(remove ? remaining : [term, ...remaining]);
    try {
      localStorage.setItem(savedSearchKey, JSON.stringify(terms));
      setSavedSearches({ key: savedSearchKey, terms });
    } catch { setFeedback("Não foi possível alterar as buscas salvas neste navegador."); }
  }

  async function searchArchive() {
    if (!queue || archiveBusy || invalidQueueDates || (!search.trim() && !queueFilterActive)) return;
    const scope = viewGeneration.current;
    const params = new URLSearchParams({ search: search.trim(), ...queueFilters, offset: String(archivePage?.nextOffset ?? 0) });
    setArchiveBusy(true);
    try {
      const response = await fetch(`/api/atendimento?${params}`, { cache: "no-store", headers: requestHeaders() });
      const data = await response.json();
      if (scope !== viewGeneration.current) return;
      if (!response.ok || data.companyId !== queue.companyId || data.username !== queue.actor.username || JSON.stringify(data.sectors) !== JSON.stringify(queue.actor.sectors)) throw new Error(data.error || "Não foi possível consultar o histórico.");
      const items = [...new Map<string, ChatConversation & { searchIdentityMatch?: boolean }>([...(archivePage?.items || []), ...data.items].map((item: ChatConversation) => [item.phone, item])).values()];
      setArchive({ key: archiveKey, items, nextOffset: data.nextOffset, hasMore: data.hasMore });
    } catch (error) {
      if (scope === viewGeneration.current) setFeedback(error instanceof Error ? error.message : "Não foi possível consultar o histórico.");
    } finally {
      if (scope === viewGeneration.current) setArchiveBusy(false);
    }
  }

  const searchMatches = useMemo(() => {
    const term = normalizeSearch(search);
    const hits = new Map<string, ChatConversation["messages"][number]>();
    const candidates = new Map<string, ChatConversation & { searchIdentityMatch?: boolean }>((queue?.items || []).map(item => [item.phone, item]));
    for (const result of archivePage?.items || []) {
      const current = candidates.get(result.phone);
      if (!current || result.revision > current.revision) candidates.set(result.phone, result);
      else if (result.revision === current.revision) candidates.set(result.phone, {
        ...current,
        searchIdentityMatch: result.searchIdentityMatch,
        messages: [...new Map([...current.messages, ...result.messages].map(message => [
          message.direction + "-" + message.id, message,
        ])).values()].sort((a, b) => a.at.localeCompare(b.at)),
      });
    }
    const items = invalidQueueDates ? [] : [...candidates.values()].filter(item => {
      const activity = item.queueActivity;
      if (!normalizeSearch(activity?.city || "").includes(normalizeSearch(viewCity))
        || !normalizeSearch(activity?.linkedUnit || activity?.site || "").includes(normalizeSearch(viewSite))
        || !normalizeSearch(activity?.service || "").includes(normalizeSearch(viewService))) return false;
      if ((mine && item.assignee !== queue?.actor.username) || (sector !== "Todos" && item.sector !== sector)) return false;
      if (!matchesWorkFilter(item, workFilter, queueClock, workFilter === "delivery" && Boolean(chatQueuePriority(item,queueClock).deliveryIssue))) return false;
      if (!term && !queueFilterActive) return true;
      const identityMatch = matchesConversationSearch(item, search) || Boolean(item.searchIdentityMatch);
      const match = queueMessageMatch(item.messages, search, queueFilters, identityMatch);
      if (match) hits.set(item.phone,match);
      return Boolean(match) || (!queueFilterActive && identityMatch);
    });
    return {items,hits};
  },[archivePage,queue,mine,sector,search,viewCity,viewSite,viewService,workFilter,queueClock,queueFilters,queueFilterActive,invalidQueueDates]);
  async function copyMessageLink(phone: string, messageKey: string) {
    const scope = viewGeneration.current;
    const url = new URL(window.location.pathname, window.location.origin);
    url.hash = new URLSearchParams({contato:phone,mensagem:messageKey}).toString();
    let result = "Link interno copiado.";
    try {
      await navigator.clipboard.writeText(url.href);
    } catch {
      result = "Não foi possível copiar o link neste navegador.";
    }
    if (scope === viewGeneration.current && selection.current === phone) setLinkStatus(result);
  }
  const matching = searchMatches.items;
  const repeatTransfers = queue?.actor.admin ? (queue.items ?? []).filter(item=>
    item.stage!=="Concluído" && recentChatTransfers(item,queueClock)>=3) : [];
  const handoffs = (queue?.items ?? []).filter(item=>item.stage!=="Concluído" && item.queueActivity?.shiftHandoffAt);
  function openQueueResult(item: ChatConversation) {
    const match = searchMatches.hits.get(item.phone);
    const query = match && matchesMessageSearch(match, search) ? search : "";
    selectConversation(item.phone,query,match ? match.direction+"-"+match.id : "",queueFilters);
  }
  const supervisorWaiting=useMemo(()=>queue?.actor.admin?unansweredChats(matching,queueClock):[],[queue?.actor.admin,matching,queueClock]);
  const supervisorOverdue=supervisorWaiting.filter(entry=>entry.elapsedMinutes>=responseTime);
  const supervisorAges=new Map(supervisorOverdue.map(entry=>[entry.chat.phone,entry.elapsedMinutes]));
  const visitNeedsAttention = (item: ChatConversation) => {
    const visit = item.queueActivity?.visit;
    const minutes = visit ? (Date.parse(visit.startsAt) - queueClock) / 60_000 : NaN;
    return Boolean(visit?.requestedChange && minutes > 0 && minutes <= 120);
  };
  const filtered = supervisorOnly&&queue?.actor.admin ? supervisorOverdue.map(entry=>entry.chat) : (waitingOnly || workFilter === "teamReply") ? unansweredChats(matching,queueClock).map(entry=>entry.chat) : sortChatQueue(matching,queueClock).sort((a,b)=> Number(chatQueuePriority(b,queueClock).urgent) - Number(chatQueuePriority(a,queueClock).urgent) || Number(visitNeedsAttention(b)) - Number(visitNeedsAttention(a)));
  const onlyWhatsAppFilters = mine || waitingOnly || supervisorOnly || sector !== "Todos" ||
    workFilter !== "all" || queueFilterActive || viewActive;
  const {rows: unifiedRows, counts: channelCounts} = inboxView(filtered, mailInbox.items, {
    channel: inboxChannel, search, whatsappFilters: onlyWhatsAppFilters,
    prioritized: item => {
      const priority = chatQueuePriority(item, queueClock);
      return priority.urgent || priority.waiting || priority.handoff;
    },
  });
  const mailOnly = inboxChannel === "email";

  const queueSummary=chatdeskSummary(queue?.items||[],queueClock);
  const loadedUnanswered=queue?.actor.admin?unansweredChats(queue.items,queueClock):[];
  const loadedSlaBreaches=loadedUnanswered.filter(entry=>entry.elapsedMinutes>=responseTime).length;
  const feedbackTone= /falha|erro|não foi possível|sem confirmação|bloquead/i.test(feedback) ? "error" : /sucesso|salv|confirmad|baixada|enviad|ativado|alteração efetuada|registrad/i.test(feedback) ? "success" : "info";
  const nextChat=nextUnansweredChat(filtered,queueClock);
  const nextClaim = queue && nextUnansweredChat(filtered.filter(item =>
    !item.assignee?.trim() && (queue.actor.admin || queue.actor.writeSectors.includes(item.sector))), queueClock);
  const workloads = new Map<string, number>();
  for (const item of queue?.items || []) {
    const assignee = item.assignee?.trim();
    if (assignee && item.stage !== "Concluído") workloads.set(assignee, (workloads.get(assignee) || 0) + 1);
  }
  const sortedWorkloads = [...workloads].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b));

  async function claimNext(item: ChatConversation) {
    const scope = viewGeneration.current;
    const inbound = latestChatInbound(item);
    if (!inbound || busy || dismissRun.current !== null) return;
    dismissRun.current = scope;
    setDismissBusy(true);
    setFeedback("");
    try {
      const response = await fetch("/api/atendimento", {
        method: "POST",
        headers: { ...requestHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claimNext", phone: item.phone, inboundId: inbound.id, requestId: crypto.randomUUID() }),
      });
      const data = await response.json();
      if (scope !== viewGeneration.current) return;
      if (!response.ok || !data.saved) throw new Error(data.error || "Não foi possível assumir a conversa.");
      selectConversation(item.phone);
      setFeedback("Conversa atribuída a você.");
      await loadQueue();
    } catch (error) {
      if (scope !== viewGeneration.current) return;
      setFeedback(error instanceof Error ? error.message : "Não foi possível assumir a conversa.");
      await loadQueue();
    } finally {
      if (scope === viewGeneration.current) {
        dismissRun.current = null;
        setDismissBusy(false);
      }
    }
  }
  const filteredHistory = (queue?.history || []).filter(item => (!historyFilter.trim() || item.recipient.toLowerCase().includes(historyFilter.trim().toLowerCase())) && (!historyDate || new Date(item.createdAt).toISOString().slice(0, 10) === historyDate));
  const assistant = localTriage(chat?.messages.filter(item => item.direction === "in").at(-1)?.text || "");
  const quickReplies = (queue?.settings.quickReplies ?? defaultChatQuickReplies).filter(reply=>reply.sector==="Todos" || reply.sector===chat?.sector);
  if (!quickReplies.some(reply => reply.shortcut === "/pendencia")) {
    quickReplies.push({ shortcut: "/pendencia", sector: "Todos", text: "Ainda temos uma pendência para concluir seu atendimento: [pendência]. O próximo passo será [próxima ação]." });
  }
  const quickReplyTerm = normalizeSearch(quickReplyQuery);
  for (const reply of [
    {shortcut:"/recebido", sector:"Todos", text:"Recebi as informações. Vou conferir e retorno por aqui."},
    {shortcut:"/obrigado", sector:"Todos", text:"Obrigado pelo retorno! Se precisar complementar algo, pode me chamar por aqui."},
    {shortcut:"/taxavisita", sector:"Todos", text:"Para este atendimento, a taxa de visita é [valor da visita], conforme a tabela aplicável. As condições são [condições da visita]. Podemos seguir com a visita?"},
  ] as const) {
    if (!quickReplies.some(existing => existing.shortcut === reply.shortcut)) quickReplies.push(reply);
  }
  const clarification = clarificationQuestion(chat?.intake?.pending);
  const selectedQuickReply = quickReplies.find(reply => reply.shortcut === quickReplyShortcut);
  const visibleQuickReplies = quickReplies.filter(reply => normalizeSearch((reply.service || "Geral") + " " + reply.shortcut + " " + reply.text).includes(quickReplyTerm));
  useEffect(()=>{if(!focused)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setFocused(false);};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[focused]);
  const draft = chat ? localOrderDraft(chat) : null;
  const otherReply = !note && activeDraft && chat && queue
    ? latestTeamReplyDuringDraft(chat.messages, queue.actor.username, activeDraft.startedAt) : undefined;
  const missingAttachment = !note && mentionsMissingAttachment(text);
  const pendingReplyFields = note ? [] : missingReplyFields(text);
  const incompleteTemplate = pendingReplyFields.length > 0;
  function prepareQuickReply(template: string) {
    const row = queue?.items.find(item => item.phone === chat?.phone);
    return fillReplyTemplate(template, {
      name: chat?.name,
      unit: row?.orderId === chat?.orderId ? row?.queueActivity?.linkedUnit : undefined,
      orderId: chat?.orderId,
    });
  }
  function insertQuickReply(value: string, shortcut?: string) {
    if (!canWrite || busy || !chat || chat.optOut || note) return;
    const prepared = prepareQuickReply(value);
    const draft = shortcut && text.trim().toLowerCase() === shortcut ? "" : text;
    const combined = draft.trim() ? draft + "\n\n" + prepared : prepared;
    if (combined.length > 3000) {
      setFeedback("O trecho excede o espaço disponível na resposta. Reduza o rascunho e tente novamente.");
      return;
    }
    setText(combined);
    document.getElementById("chat-message")?.focus();
  }
  const documents = useMemo(() => documentDispatchHistory(chat?.messages ?? []), [chat?.messages]);
  const partStates = useMemo(() => complaintPartStates(chat?.messages ?? []), [chat?.messages]);
  const closedComplaints = useMemo(() => new Set(chat?.messages.map(m => m.complaintClosure?.sourceId)), [chat?.messages]);
  const complaintUpdates = useMemo(() => new Set(openComplaintUpdates(chat?.messages ?? []).map(m => m.id)), [chat?.messages]);
  const pin = chat ? activeChatPin(chat, queueClock) : undefined;
  const evidence=chat&&queue?.actor.admin?latestChatEvidence(chat.messages):null;
  const canWrite = Boolean(queue?.actor.admin || (chat && queue?.actor.writeSectors.includes(chat.sector)));
  async function markAnswered(item: ChatConversation) {
    const scope = viewGeneration.current;
    const inbound = latestChatInbound(item);
    if (!queue || !inbound || dismissRun.current !== null || !canMarkChatAnswered(queue.actor,item,queueClock)) return;
    dismissRun.current = scope; setDismissBusy(true); setFeedback("");
    try {
      const response = await fetch("/api/atendimento", { method:"POST", headers:{...requestHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({ action:"markAnswered", phone:item.phone, inboundId:inbound.id, requestId:crypto.randomUUID() }) });
      const data = await response.json();
      if (scope !== viewGeneration.current) return;
      if (!response.ok || !data.saved || !data.item) throw new Error(data.error || "Não foi possível dar baixa nesta pendência.");
      const updated = data.item as ChatConversation;
      setQueue(previous => previous && ({...previous,items:previous.items.map(row =>
        row.phone === updated.phone && row.revision <= updated.revision ? updated : row)}));
      setChat(previous => previous && previous.phone === updated.phone && previous.revision <= updated.revision ?
        {...previous, revision:updated.revision, markedAsAnswered:updated.markedAsAnswered} : previous);
      setFeedback("Pendência baixada internamente. Nenhuma mensagem foi enviada.");
      if (selection.current === item.phone) void loadChat(item.phone);
    } catch (error) {
      if (scope !== viewGeneration.current) return;
      setFeedback(error instanceof Error ? error.message : "Não foi possível confirmar a baixa. Atualize a fila antes de repetir.");
      void loadQueue();
      if (selection.current === item.phone) void loadChat(item.phone);
    } finally {
      if (dismissRun.current === scope) { dismissRun.current = null; setDismissBusy(false); }
    }
  }
  function answerButton(item: ChatConversation, className?: string, short = false) {
    if (!queue || !canMarkChatAnswered(queue.actor,item,queueClock)) return null;
    const label = isClosingThanks(latestChatInbound(item)) ? "Dispensar agradecimento" : "Marcar como respondida";
    return <button type="button" className={className} aria-label={`${label}: ${item.name || "conversa"}`}
      title={`${label} (sem enviar mensagem)`} disabled={busy || dismissBusy}
      onClick={()=>void markAnswered(item)}><CheckCheck size={16} aria-hidden="true"/>{!short && label}</button>;
  }
  async function acceptTransfer(invitation: TransferInvitation) {
    if (busy) return;
    const scope = viewGeneration.current;
    setBusy(true);
    setFeedback("");
    try {
      const response = await fetch("/api/atendimento", {
        method: "POST",
        headers: {...requestHeaders(), "Content-Type": "application/json"},
        body: JSON.stringify({
          phone: invitation.phone, action: "acceptTransfer", transferId: invitation.id, requestId: crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (scope !== viewGeneration.current) return;
      if (!response.ok) throw new Error(data.error || "Não foi possível aceitar a transferência.");
      setInboxChannel("whatsapp");
      selectConversation(invitation.phone);
      setFeedback("Transferência aceita. Você é responsável pela conversa.");
    } catch (error) {
      if (scope === viewGeneration.current) setFeedback(error instanceof Error ? error.message : "Falha ao aceitar a transferência.");
    } finally {
      if (scope === viewGeneration.current) {
        setBusy(false);
        await loadQueue();
      }
    }
  }
  async function command(action: string, extra: Record<string, unknown> = {}) {
    const scope=viewGeneration.current;
    if (!chat || !queue) return false;
    const body = { phone: chat.phone, action, ...extra };
    const key = JSON.stringify(body);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    setBusy(true); setFeedback("");
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...body, requestId: pending.current.id }) });
      const data = await response.json(); if(scope!==viewGeneration.current)return false;
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setFeedback(data.message || "Alteração efetuada.");
      if (data.saved || data.status === "accepted") { pending.current = null;
        if(action==="followUp"){setFollowUpSource("");setFollowUpNote("");setFollowUpDue("");setFollowUpOwner("self");}
        if(action==="replyNote")setNoteReply(null); if (action === "send" && extra.quoteId) setQuote(current => current && current.id === extra.quoteId && current.phone === chat.phone && current.companyId === chat.companyId ? null : current); if ((action === "note" || action === "replyNote" || action === "send") && typeof extra.text === "string") updateDraft(chat.phone, action !== "send", previous => previous === extra.text ? "" : previous); }
      await loadChat(chat.phone);
      await loadQueue();
      return true;
    } catch (error) { if(scope!==viewGeneration.current)return false; setFeedback(error instanceof Error ? error.message : "Solicitação sem confirmação. Confira o histórico antes de repetir."); return false; }
    finally { if(scope===viewGeneration.current)setBusy(false); }
  }
  async function startConversation(event: FormEvent<HTMLFormElement>) {
    const scope=viewGeneration.current;
    event.preventDefault();
    if (startBusy || !queue) return;
    setStartBusy(true); setStartNotice("");
    try {
      const response = await fetch("/api/atendimento/iniciar", {
        method: "POST",
        headers: { ...requestHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ phone: newPhone }),
      });
      const data: {error?:string;phone?:string;exists?:boolean;message?:string;optOut?:boolean} = await response.json(); if(scope!==viewGeneration.current)return;
      if (!response.ok || !data.exists || !data.phone) throw new Error(data.error || "O WhatsApp não confirmou o número.");
      setStartNotice((data.message || "Número confirmado.") + (data.optOut ? " Atenção: cliente solicitou não receber mensagens." : ""));
      setNewPhone("");
      setSearch("");
      setViewCity("");setViewSite("");setViewService("");setSector("Todos");setWorkFilter("all");setQueueFilters(emptyMessageFilters); setMine(false); setWaitingOnly(false);
      await loadQueue();
      if(scope!==viewGeneration.current)return;
      selectConversation(data.phone);
    } catch (error) { if(scope!==viewGeneration.current)return;
      setStartNotice(error instanceof Error ? error.message : "Não foi possível consultar o WhatsApp.");
    } finally { if(scope===viewGeneration.current)setStartBusy(false); }
  }
  async function moveCrmStage(phone: string, stage: typeof chatStages[number]) {
    const scope=viewGeneration.current;
    const requestId = crypto.randomUUID();
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ phone, action: "stage", stage, requestId }) });
      const data = await response.json(); if(scope!==viewGeneration.current)return;
      if (!response.ok) throw new Error(data.error || "Não foi possível mover o atendimento.");
      setFeedback(`Atendimento movido para ${stage}.`);
      await loadQueue();
      if (selected === phone) await loadChat(phone);
    } catch (error) { if(scope!==viewGeneration.current)return; setFeedback(error instanceof Error ? error.message : "Não foi possível mover o atendimento."); }
  }
  async function runMediaTrial(id:string,phone:string) {
    const scope=viewGeneration.current;
    setBusy(true);
    try {
      const response=await fetch("/api/atendimento/teste-midia",{method:"POST",headers:{...requestHeaders(),"Content-Type":"application/json"},body:JSON.stringify({id,confirmSynthetic:true})});
      const data=await response.json(); if(scope!==viewGeneration.current)return;
      setMediaResult({id,phone,text:response.ok ? data.text : data.error || "Análise indisponível."});
      void loadChat(phone);
    } catch {if(scope!==viewGeneration.current)return;setMediaResult({id,phone,text:"Não consegui concluir o teste. Não vou reenviar automaticamente."});}
    finally {if(scope===viewGeneration.current){setMediaSelection(null);setBusy(false);}}
  }
  async function toggleBotEnabled() {
    const scope=viewGeneration.current;
    if (!settings) return;
    const next = { ...settings, botEnabled: !settings.botEnabled };
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...next, action: "settings" }) });
      const data = await response.json(); if(scope!==viewGeneration.current)return; if (!response.ok) throw new Error(data.error || "Não foi possível atualizar o assistente.");
      setSettings(data.settings); setFeedback(`Assistente ${data.settings.botEnabled ? "ativado" : "desativado"} para novas mensagens.`);
    } catch (error) { if(scope!==viewGeneration.current)return; setFeedback(error instanceof Error ? error.message : "Não foi possível atualizar o assistente."); }
    finally { if(scope===viewGeneration.current)setBusy(false); }
  }
  async function saveSettings() {
    const scope=viewGeneration.current;
    if (!settings) return;
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...settings, action: "settings" }) });
      const data = await response.json(); if(scope!==viewGeneration.current)return; if (!response.ok) throw new Error(data.error);
      setSettings(data.settings); setFeedback("Configuração da empresa salva."); void loadQueue();
    } catch (error) { if(scope!==viewGeneration.current)return; setFeedback(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { if(scope===viewGeneration.current)setBusy(false); }
  }
  async function configureInbound() {
    const scope=viewGeneration.current;
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento/recebimento", { method: "POST", headers: requestHeaders() });
      const data = await response.json(); if(scope!==viewGeneration.current)return; if (!response.ok) throw new Error(data.error);
      setFeedback("Recebimento de mensagens e confirmações de entrega ativado nesta empresa.");
    } catch (error) { if(scope!==viewGeneration.current)return; setFeedback(error instanceof Error ? error.message : "Recebimento indisponível."); }
    finally { if(scope===viewGeneration.current)setBusy(false); }
  }
  const insertVisitDraft = chat && canWrite && !chat.optOut ? (message: string) => {
    setNote(false);
    updateDraft(chat.phone, false, previous => previous.trim() ? previous + "\n\n" + message : message);
    setMobilePane("conversa");
    window.requestAnimationFrame(() => document.getElementById("chat-message")?.focus());
  } : undefined;
  return <main data-proar-appearance={darkMode?"dark":"light"} className={`proar-ui-surface proar-ui-attendance ${styles.workspace} ${darkMode ? styles.workspaceDark : ""} ${focused ? styles.workspaceFocused : ""}`} aria-busy={loading || busy}>
    <aside className={styles.rail} aria-label="Navegação ProAR"><Link className={styles.brandMark} href="/" title="Voltar ao ProAR">P<span className={styles.srOnly}>ProAR</span></Link><span className={styles.railWordmark} aria-hidden="true">ProAR<small>{settings?.companyName||"Gestão de serviços"}</small></span><span className={styles.railDivider}/>{queue&&<nav className={styles.railNav} aria-label="Atalhos da central">{mainTabs.filter(item=>(item!=="Automações"&&item!=="Prospecção IA")||queue.actor.admin).map(item=>{const Icon=tabIcons[item];return <button key={item} type="button" title={item} aria-label={item} aria-current={!webmailOpen&&tab===item?"page":undefined} className={!webmailOpen&&tab===item?styles.railActive:undefined} onClick={()=>{setWebmailOpen(false);setTab(item);}}><Icon size={20}/></button>;})}<button type="button" title="E-mail" aria-label="E-mail" aria-current={webmailOpen?"page":undefined} className={webmailOpen?styles.railActive:undefined} onClick={()=>openBox()}><Mail size={20}/></button>{queue.actor.admin&&<button type="button" title="Lembretes" aria-label="Lembretes" onClick={()=>{setWebmailOpen(false);setTab("Lembretes");}}><Bell size={20}/></button>}</nav>}<Link className={styles.railBack} href="/" title="Voltar ao sistema" aria-label="Voltar ao sistema"><ArrowLeft size={20}/></Link></aside>
    <div className={styles.content}>
    <header className={styles.header}><div><div className={styles.breadcrumb}><Link href="/">ProAR</Link><ChevronRight size={12}/><span>Relacionamento com o cliente</span></div><ProarModuleTitle icon={Headphones} moduleName="Atendimento" tone="cyan">Central de atendimento</ProarModuleTitle><p>Organize conversas, acompanhe sua equipe e dê continuidade a cada solicitação.</p></div><div className={styles.headerActions}><span className={styles.company}><Building2 size={15}/>{settings?.companyName || "Sua empresa"}</span><div className={styles.operator}><span className={styles.avatar}>{queue ? initials(queue.actor.displayName) : <UserRound size={17}/>}</span><span><b>{queue?.actor.displayName || (loading ? "Carregando…" : "Acesse sua conta")}</b><small>{queue?.actor.role || "Acesso por empresa"}</small></span></div><button type="button" className={styles.themeToggle} onClick={toggleTheme} aria-pressed={darkMode} aria-label={darkMode?"Ativar tema claro":"Ativar tema escuro"} title={darkMode?"Mudar para tema claro":"Mudar para tema escuro"}>{darkMode?<Sun size={16}/>:<Moon size={16}/>}<span>{darkMode?"Claro":"Escuro"}</span></button>{queue&&<button className={styles.focusToggle} aria-pressed={focused} onClick={()=>setFocused(value=>!value)} title={focused?"Reduzir painel (Esc)":"Ampliar painel"}>{focused?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{focused?"Reduzir":"Ampliar"}</span></button>}{queue&&<InboxAlerts key={JSON.stringify([queue.companyId,queue.actor.username,queue.actor.admin])} chats={queue.items} inbox={mailInbox} onOpenChat={phone=>{setWebmailOpen(false);setInboxChannel("whatsapp");setTab("Atendimentos");selectConversation(phone);}} onOpenMail={openMail} onOpenBox={()=>openBox(true)}/>}{queue&&<button className={styles.refresh} disabled={busy || loading} title="Atualizar atendimentos" onClick={() => void loadQueue()}><RefreshCw size={16}/><span>Atualizar</span></button>}</div></header>
    {queue&&<div className={styles.areaBar}><nav className={styles.tabs} aria-label="Áreas da central">{mainTabs.filter(item=>(item!=="Automações"&&item!=="Prospecção IA")||queue.actor.admin).map(item=>{const Icon=tabIcons[item];return <button key={item} type="button" data-proar-brand-nav data-proar-brand={moduleBrandTone(item)} aria-current={!webmailOpen&&tab===item?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab(item);}}><Icon size={17} aria-hidden="true"/>{item}{item==="Atendimentos"&&<span className={styles.tabCount}>{queue.items.length}</span>}</button>;})}<button className={styles.webmailShortcut} type="button" data-proar-brand-nav data-proar-brand={moduleBrandTone("E-mail")} onClick={()=>openBox()} aria-current={webmailOpen?"page":undefined}><Mail size={16} aria-hidden="true"/>E-mail</button></nav>
      {queue.actor.admin&&<details className={styles.adminTools}><summary><Settings2 size={16} aria-hidden="true"/> Administração <ChevronRight size={14} aria-hidden="true"/></summary><nav aria-label="Ferramentas administrativas">
        {adminTabs.map(item=>{const Icon=tabIcons[item];return <button key={item} type="button" data-proar-brand-nav data-proar-brand={moduleBrandTone(item)} aria-current={!webmailOpen&&tab===item?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab(item);}}><Icon size={15} aria-hidden="true"/>{item==="Assistente local"?"Assistente":item==="Conexão"?"Conexão WhatsApp":item}</button>;})}
        <Link href="/atendimento/pendencias"><Bell size={15} aria-hidden="true"/> Pendências do dia</Link>
      </nav></details>}
    </div>}
    <div className={styles.channelLayout} data-email={webmailOpen} data-ready={!!queue} data-desk-overview={!!queue&&tab==="Atendimentos"&&!webmailOpen&&!focused}>
    <div className={styles.operationalPane} hidden={webmailOpen && tab!=="Atendimentos" && !!queue}>
    {queue&&loadError&&<p className={styles.loadError} role="alert">{loadError}</p>}
    {queue&&feedback&&<p className={styles.feedback} data-tone={feedbackTone} role={feedbackTone==="error"?"alert":"status"} aria-live={feedbackTone==="error"?"assertive":"polite"}><span aria-hidden="true">{feedbackTone==="error"?<AlertTriangle size={16}/>:feedbackTone==="success"?<CheckCircle2 size={16}/>:<Info size={16}/>}</span>{feedback}</p>}
    {!queue&&<div className={styles.initialView}><section className={styles.loginEmpty} aria-label="Acesso à central"><span className={styles.emptyIcon}><Headphones size={30} aria-hidden="true"/></span><h2>{loading?"Preparando sua central":signedOut?"Entre para acessar o atendimento":accessDenied?"Acesso não liberado":"Não foi possível carregar a central"}</h2><p>{loading?"Carregando as configurações da empresa e suas permissões de atendimento.":signedOut?"Use sua conta do ProAR para abrir as conversas e ferramentas da sua empresa.":accessDenied?loadError:"Tente carregar novamente. Se o problema continuar, volte ao ProAR."}</p>{!loading&&<div className={styles.landingActions}>{signedOut?<Link className={styles.primaryCta} href="/">Entrar no ProAR <ChevronRight size={16} aria-hidden="true"/></Link>:<><button className={styles.primaryCta} type="button" onClick={()=>void loadQueue()}>Tentar novamente <RefreshCw size={16} aria-hidden="true"/></button><Link className={styles.secondaryCta} href="/">Voltar ao ProAR</Link></>}</div>}</section></div>}
    {queue && tab === "Atendimentos" && <>{!webmailOpen&&!focused&&<section className={styles.deskOverview} aria-label="Resumo da central — registros carregados"><article data-overview="mail"><span className={styles.overviewIcon}><Mail size={21} aria-hidden="true"/></span><div><small>Contas conectadas</small><strong>{mailInbox.confirmed?mailInbox.connected:"—"}</strong><span>{mailInbox.unavailable? "Há caixas indisponíveis":mailInbox.confirmed?"Contas conectadas":"Aguardando consulta"}</span></div></article><article data-overview="waiting"><span className={styles.overviewIcon}><Clock3 size={21} aria-hidden="true"/></span><div><small>Aguardando resposta</small><strong>{queueSummary.waiting}</strong><span>Atendimentos carregados</span></div></article><article data-overview="unread"><span className={styles.overviewIcon}><MessageSquare size={21} aria-hidden="true"/></span><div><small>E-mails não lidos</small><strong>{mailInbox.items.filter(item=>item.unread).length}</strong><span>Mensagens recentes</span></div></article>{queue.actor.admin&&<article data-overview="sla"><span className={styles.overviewIcon}><ShieldCheck size={21} aria-hidden="true"/></span><div><small>SLA / Prioridade</small><strong>{loadedSlaBreaches}</strong><span>Fora do prazo de {responseTime} min</span></div></article>}<button className={styles.overviewOpen} type="button" onClick={()=>openBox()}><Inbox size={19} aria-hidden="true"/> Abrir caixa <ChevronRight size={15} aria-hidden="true"/></button></section>}{inboxChannel!=="email" && nextChat && !loadError && !focused && <section className={styles.nextChat} aria-label="Próxima ação no atendimento">
      <span className={styles.nextChatIcon} aria-hidden="true"><MessageSquare size={17}/></span>
      <div><h2>Conversa mais antiga sem resposta</h2><p><strong>{nextChat.chat.name || "Contato sem nome"}</strong> · {nextChat.chat.sector} · {chatWaitingLabel(nextChat.elapsedMinutes)}</p>
        {queue.hasMore && <small>Entre as conversas carregadas com os filtros atuais.</small>}</div>
      <div className={styles.nextChatActions}><button type="button" onClick={()=>selectConversation(nextChat.chat.phone)}>Abrir conversa <ChevronRight size={15} aria-hidden="true"/></button>{answerButton(nextChat.chat)}{nextClaim && <button type="button" disabled={busy || dismissBusy} title={nextClaim.chat.name || "Conversa sem responsável"} onClick={() => void claimNext(nextClaim.chat)}>Assumir próxima sem responsável</button>}</div>
    </section>}<nav className={styles.mobileNav} aria-label="Visão do atendimento"><button aria-pressed={mobilePane==="fila"} onClick={()=>setMobilePane("fila")}>Fila {unifiedRows.length}</button><button disabled={!selected} aria-pressed={mobilePane==="conversa"} onClick={()=>setMobilePane("conversa")}>Conversa</button><button disabled={!chat} aria-pressed={mobilePane==="ficha"} onClick={()=>{setAssistantOpen(true);setMobilePane("ficha");}}>Ficha</button></nav><div data-pane={mobilePane} className={`${styles.desk} ${!chat ? styles.deskIdle : ""} ${!assistantOpen ? styles.deskCollapsed : ""}`}>
      <aside className={styles.queue} aria-label="Caixa de entrada"><div className={styles.queueControls}><div className={styles.queueTitle}><div><span className={styles.eyebrow}>CAIXA DE ENTRADA</span><h2>Conversas <span>{unifiedRows.length}</span></h2></div>{(queue.actor.admin||queue.actor.writeSectors.includes("Geral"))&&<button type="button" aria-expanded={showNew} onClick={()=>{setInboxChannel("whatsapp");setShowNew(value=>!value);}}><Plus size={15} aria-hidden="true"/> Nova conversa</button>}</div><div className={styles.channelFilters} role="group" aria-label="Canal da caixa de entrada">{([{key:"all",label:"Todos"},{key:"whatsapp",label:"WhatsApp"},{key:"email",label:"E-mail"}] as const).map(channel=><button key={channel.key} type="button" data-channel={channel.key} aria-pressed={inboxChannel===channel.key} onClick={()=>{setInboxChannel(channel.key);if(channel.key!=="email")setWebmailOpen(false);}}>{channel.key==="whatsapp"?<MessageSquare size={13} aria-hidden="true"/>:channel.key==="email"?<Mail size={13} aria-hidden="true"/>:<Inbox size={13} aria-hidden="true"/>}{channel.label}<span className={styles.channelCount} title="Registros carregados">{channelCounts[channel.key]}</span></button>)}</div>{!mailOnly && <div className={styles.queueTabs} role="group" aria-label="Filtro da fila"><button aria-pressed={!mine&&!waitingOnly&&!supervisorOnly} onClick={()=>{setMine(false);setWaitingOnly(false);setSupervisorOnly(false);}}>Geral</button><button aria-pressed={mine} onClick={()=>{setMine(true);setWaitingOnly(false);setSupervisorOnly(false);}}>Meus</button><button aria-pressed={waitingOnly} onClick={()=>{setMine(false);setWaitingOnly(true);setSupervisorOnly(false);}}>Cliente aguardando</button></div>}<label className={styles.searchField}><Search size={16}/><input ref={queueSearch} aria-label="Buscar atendimento" onKeyDown={event=>{
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        const first = unifiedRows[0];
        if (!first) {
          if (inboxChannel !== "email" && (!archivePage || archivePage.hasMore)) void searchArchive();
          return;
        }
        if(first.channel==="email")openMail(first.mail);
        else openQueueResult(first.chat);
      }} value={search} onChange={event => setSearch(event.target.value)} placeholder={mailOnly ? "Buscar remetente, assunto ou conta" : "Buscar cliente, telefone, OS ou mensagem"} maxLength={200}/></label></div>
      <div ref={queuePanel} className={styles.queueList} onScroll={event=>{
        const panel=event.currentTarget;
        if(inboxChannel!=="email"&&panel.scrollHeight-panel.scrollTop-panel.clientHeight<=48)void loadOlderQueue();
      }}>
        {inboxChannel !== "email" && (search.trim() || queueFilterActive) && !invalidQueueDates && <div>
          {(!archivePage || archivePage.hasMore) && <button type="button" disabled={archiveBusy} onClick={() => void searchArchive()}>
            {archiveBusy ? "Buscando…" : archivePage ? "Buscar na próxima página do histórico" : "Buscar também no histórico"}
          </button>}
          {archivePage && <p role="status">{filtered.length} conversa(s) de WhatsApp com os filtros atuais{archivePage.hasMore ? ". Há mais páginas do histórico." : "."}</p>}
        </div>}
        {!mailOnly && onlyWhatsAppFilters && <div role="status">
          <span>Filtros ativos · {[
            queueFilters.from && `De ${queueFilters.from}`, queueFilters.to && `Até ${queueFilters.to}`,
            queueFilters.media && `Anexo: ${queueFilters.media}`, queueFilters.sender.trim() && `Remetente: ${queueFilters.sender.trim()}`,
            sector !== "Todos" && `Setor: ${sector}`, mine && "Meus atendimentos", waitingOnly && "Aguardando resposta",
            supervisorOnly && "Espera acima do prazo", viewCity && `Cidade: ${viewCity}`, viewSite && `Unidade: ${viewSite}`,
            viewService && `Serviço: ${viewService}`, workFilter !== "all" && "Situação da fila",
          ].filter(Boolean).join(" · ")}</span>
          <button type="button" onClick={() => {
            setQueueFilters(emptyMessageFilters); setViewCity(""); setViewSite(""); setViewService(""); setSector("Todos");
            setMine(false); setWaitingOnly(false); setSupervisorOnly(false); setWorkFilter("all");
          }}>Limpar filtros</button>
        </div>}
        {!mailOnly && invalidQueueDates && <p role="alert">A data inicial deve vir antes da final ou ser igual a ela.</p>}{!mailOnly && showNew&&(queue.actor.admin || queue.actor.writeSectors.includes("Geral")) && <form className={styles.newContact} onSubmit={event=>void startConversation(event)}>
          <label htmlFor="chatdesk-new-phone">Nova conversa por número</label>
          <div className={styles.newContactRow}>
            <input id="chatdesk-new-phone" type="tel" inputMode="tel" autoComplete="off" placeholder="(17) 99999-9999" value={newPhone} maxLength={22} onChange={event=>{setNewPhone(event.target.value);setStartNotice("");}} required/>
            <button type="submit" disabled={startBusy || !newPhone.trim()}>{startBusy ? "Verificando…" : "Verificar e abrir"}</button>
          </div>
          <small>Consulta o WhatsApp conectado desta empresa. Não envia mensagem automaticamente.</small>
          {startNotice && <p role="status" className={styles.newContactNotice}>{startNotice}</p>}
        </form>}
        <details className={styles.queueOptions}>
          <summary>Opções da fila</summary>
          {inboxChannel !== "email" && <>
          <div className={styles.filters}><select aria-label="Filtrar setor" value={sector} onChange={event => setSector(event.target.value)}><option>Todos</option>{queue.actor.sectors.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Situação do atendimento" value={workFilter} onChange={event=>setWorkFilter(event.target.value as WorkFilter)}>{Object.entries(workFilters).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div><details><summary>Minha visualização{viewActive ? " · filtros ativos" : ""}</summary>
          <label>Cidade<input value={viewCity} maxLength={100} onChange={event=>setViewCity(event.target.value)}/></label>
          <label>Unidade<input value={viewSite} maxLength={100} onChange={event=>setViewSite(event.target.value)}/></label>
          <label>Serviço<input value={viewService} maxLength={100} onChange={event=>setViewService(event.target.value)}/></label>
          <button type="button" onClick={() => {
            try { localStorage.setItem(viewKey, JSON.stringify({city:viewCity,site:viewSite,service:viewService,sector})); setFeedback("Visualização salva neste navegador."); }
            catch { setFeedback("Não foi possível salvar a visualização neste navegador."); }
          }}>Salvar visualização atual</button>
          <button type="button" onClick={() => {
            try {
              const raw = localStorage.getItem(viewKey);
              if (!raw) { setFeedback("Nenhuma visualização salva neste navegador."); return; }
              const saved = JSON.parse(raw);
              const field = (value: unknown) => typeof value === "string" ? value.slice(0,100) : "";
              setViewCity(field(saved.city)); setViewSite(field(saved.site)); setViewService(field(saved.service));
              setSector(queue.actor.sectors.some(value => value === saved.sector) ? saved.sector : "Todos");
              setFeedback("Visualização carregada.");
            } catch { setFeedback("Não foi possível carregar a visualização salva."); }
          }}>Carregar visualização salva</button>
          <button type="button" onClick={()=>{setViewCity("");setViewSite("");setViewService("");setSector("Todos");}}>Limpar filtros da visualização</button>
          <small>Filtros sobre as conversas carregadas, com unidade da OS quando disponível.</small>
        </details>
        <details><summary>Filtrar mensagens da fila{queueFilterActive ? " • ativo" : ""}</summary>
          <label>De <input type="date" value={queueFilters.from} onChange={event=>setQueueFilters({...queueFilters,from:event.target.value})}/></label>
          <label>Até <input type="date" value={queueFilters.to} onChange={event=>setQueueFilters({...queueFilters,to:event.target.value})}/></label>
          <label>Anexo <select value={queueFilters.media} onChange={event=>setQueueFilters({...queueFilters,media:event.target.value})}><option value="">Todos</option><option value="foto">Foto</option><option value="áudio">Áudio</option><option value="vídeo">Vídeo</option><option value="documento">Documento</option></select></label>
          <label>Remetente da equipe <input value={queueFilters.sender} maxLength={100} onChange={event => setQueueFilters({...queueFilters,sender:event.target.value})} placeholder="Usuário que enviou"/></label>
          <button type="button" onClick={()=>setQueueFilters(emptyMessageFilters)}>Limpar filtros de mensagens</button>
        </details>
          </>}
        <details open={inboxChannel === "email" || undefined}><summary>Buscas salvas</summary>
          <button type="button" disabled={!search.trim()} onClick={() => updateSavedSearch(search)}>Salvar busca atual</button>
          {savedTerms.length > 0 && <ul>{savedTerms.map(term => <li key={term}>
            <button type="button" onClick={() => setSearch(term)}>{term}</button>
            <button type="button" aria-label={`Remover busca ${term}`} onClick={() => updateSavedSearch(term, true)}>Remover</button>
          </li>)}</ul>}
        </details>
        </details>
        {inboxChannel !== "email" && queue.actor.admin && !loadError && <details className={styles.queueOptions}>
          <summary>Supervisão · {supervisorOverdue.length} acima do prazo</summary>
          <section className={styles.supervisorQueue} aria-label="Supervisão de respostas">
          <div><b>Sem resposta ao cliente</b><small>{supervisorWaiting.length} na fila • {supervisorOverdue.length} no limite selecionado</small></div>
          <label>Tempo mínimo<select value={responseTime} onChange={event=>setResponseTime(Number(event.target.value))}><option value={0}>Qualquer tempo</option><option value={5}>5 minutos</option><option value={15}>15 minutos</option><option value={30}>30 minutos</option><option value={60}>1 hora</option></select></label>
          <button type="button" aria-pressed={supervisorOnly} onClick={()=>{setMine(false);setWaitingOnly(false);setSupervisorOnly(value=>!value);}}>{supervisorOnly?"Remover filtro sem resposta":"Mostrar sem resposta"}</button>
          {sortedWorkloads.length > 0 && <details><summary>Conversas abertas por atendente</summary><ul>{sortedWorkloads.map(([name,count]) => <li key={name}>{name} · {count}</li>)}</ul><small>Dados da fila carregada.</small></details>}
          <small>Contagem das conversas carregadas com os filtros atuais.{queue.hasMore?" Carregue mais para ampliar a busca.":""}</small>
        </section></details>}{!mailOnly && <small className={styles.queueScope}>{supervisorOnly&&queue.actor.admin?"Da espera mais antiga para a mais recente":"Prioridade dos atendimentos carregados"}</small>}
        {inboxChannel!=="email" && Boolean(queue.transfers?.length) && <details>
          <summary>Transferências para aceitar ({queue.transfers?.length})</summary>
          <ul className={styles.automationHistory}>{queue.transfers?.map(invitation=><li key={invitation.id}>
            <strong>{invitation.from} → {invitation.to}</strong>
            <small>Final {invitation.phone.slice(-4)} · {stamp(invitation.requestedAt)}</small>
            <button type="button" disabled={busy} onClick={()=>void acceptTransfer(invitation)}>Aceitar e assumir</button>
          </li>)}</ul>
        </details>}
        {inboxChannel!=="email" && repeatTransfers.length>0 && <details>
          <summary>{repeatTransfers.length} conversas com transferências repetidas</summary>
          <ul className={styles.automationHistory}>{repeatTransfers.map(item=><li key={item.phone}>
            <button type="button" onClick={()=>selectConversation(item.phone)}>{item.name || "Contato sem nome"}</button>
            <small>{item.sector} · 3 ou mais transferências em 24h</small>
          </li>)}</ul>
          <small>Considera as conversas carregadas.</small>
        </details>}
        {inboxChannel!=="email" && handoffs.length>0 && <details>
          <summary>Passagens de turno ({handoffs.length})</summary>
          <ul className={styles.automationHistory}>{handoffs.map(item=><li key={item.phone}>
            <button type="button" onClick={()=>{selectConversation(item.phone);setContextTab("Tarefa");setAssistantOpen(true);setMobilePane("ficha");}}>
              {item.name || "Contato sem nome"}
            </button>
            <small>{stamp(item.queueActivity!.shiftHandoffAt!)} · {item.sector}</small>
          </li>)}</ul>
        </details>}
        {inboxChannel!=="whatsapp" && mailInbox.unavailable>0 && <small className={styles.queueScope}>E-mail parcialmente indisponível.</small>}
        {inboxChannel==="all" && onlyWhatsAppFilters && <small className={styles.queueScope}>Os filtros de atendimento ativos mostram só WhatsApp.</small>}
        {inboxChannel==="email" && <button type="button" onClick={()=>openBox(true)}>Abrir caixa de e-mail</button>}
        {mailOnly && !unifiedRows.length && <div className={styles.queueEmpty}>
          <span><Mail size={26}/></span>
          <b>{search.trim() ? "Nenhum e-mail encontrado" : "Nenhum e-mail carregado"}</b>
          {search.trim() && <button type="button" onClick={() => setSearch("")}>Limpar busca</button>}
        </div>}
        {!mailOnly && !unifiedRows.length && <div className={styles.queueEmpty}><span><Inbox size={26}/></span><b>{search || queueFilterActive || viewActive || mine || waitingOnly || supervisorOnly || sector !== "Todos" || workFilter !== "all" ? "Nenhum resultado" : "Sua fila está organizada"}</b><p>{supervisorOnly ? "Nenhuma conversa carregada atingiu esse tempo de espera." : search || queueFilterActive || viewActive || mine || waitingOnly || sector !== "Todos" || workFilter !== "all" ? "Experimente outro termo ou ajuste os filtros para encontrar o atendimento." : "As novas conversas aparecerão aqui quando o WhatsApp da empresa estiver conectado."}</p>{queue.actor.admin && workFilter === "all" && !search && <button type="button" onClick={() => setTab("Conexão")}><Plug size={14}/> Configurar WhatsApp</button>}{(search || queueFilterActive || viewActive || mine || waitingOnly || supervisorOnly || sector !== "Todos" || workFilter !== "all") && <button type="button" onClick={()=>{setSearch("");setMine(false);setWaitingOnly(false);setSupervisorOnly(false);setViewCity("");setViewSite("");setViewService("");setSector("Todos");setWorkFilter("all");setQueueFilters(emptyMessageFilters);}}><RefreshCw size={14}/> Limpar busca e filtros</button>}</div>}
        {unifiedRows.map(entry => {
          if (entry.channel === "email") {
            const item = entry.mail;
            const chosen = webmailOpen && !fullMailbox && mailSelection?.accountId === item.accountId &&
              mailSelection.validity === item.validity && mailSelection.uid === item.uid;
            return <div key={item.accountId+":"+item.validity+":"+item.uid} className={styles.queueCard} data-channel="email"
              data-mail-tone={mailPalette[item.accountId]} data-unread={item.unread}>
              <button type="button" className={styles.contact} aria-current={chosen?"true":undefined} onClick={()=>{preserveQueuePosition();openMail(item);}}>
                <ContactAvatar name={item.sender} stableKey={item.sender}/>
                <span className={styles.contactBody}><strong><MessageHighlight text={item.sender} ranges={messageMatches(item.sender,search)}/></strong><span className={styles.mailSubject}><MessageHighlight text={item.subject} ranges={messageMatches(item.subject,search)}/></span>
                  <span className={styles.cardMeta}><small className={styles.channelBadge} data-channel="email" title={item.address}><MessageHighlight text={item.address} ranges={messageMatches(item.address,search)}/></small>
                  {item.unread&&<small>Não lido</small>}{item.date&&<time dateTime={item.date}>{stamp(item.date)}</time>}</span></span>
              </button>
            </div>;
          }
          const item = entry.chat;
          const reminder = complaintReminder(item.queueActivity?.complaintUpdateDate, queueClock);
          const priority = chatQueuePriority(item, queueClock);
          const match = searchMatches.hits.get(item.phone);
          const matchedText = match && queueMessagePreview(match, search);
          return <div key={item.phone} className={styles.queueCard} data-tone={attendanceTone(priority, item.stage, item.assignee)}><button type="button" className={`${styles.contact} ${selected === item.phone ? styles.selected : ""}`} onClick={() => { openQueueResult(item); setTab("Atendimentos"); }}><ContactAvatar name={item.name} stableKey={item.phone}/><span className={styles.contactBody}><strong>{item.name || "Contato sem nome"}</strong>{matchesQueuePhone(item.phone, search) && <small>Telefone · {item.phone}</small>}{!!item.queueActivity?.arrivedParts && <small className={styles.waitingBadge}><Bell size={13} aria-hidden="true"/> Peça recebida · conferir retorno</small>}{reminder && <small className={styles.waitingBadge}><Bell size={13} aria-hidden="true"/> {reminder}</small>}{item.queueActivity?.visit && Date.parse(item.queueActivity.visit.startsAt) > queueClock && <small className={visitNeedsAttention(item) ? styles.urgentBadge : styles.waitingBadge}>
            <Bell size={13} aria-hidden="true"/> {visitNeedsAttention(item) ? "Pedido de alteração próximo da visita" : "Visita hoje"} · {stamp(item.queueActivity.visit.startsAt)}
          </small>}{item.queueActivity?.linkedUnit ? <small>Unidade da OS · {item.queueActivity.linkedUnit}</small> : item.queueActivity?.site && <small>Unidade informada · {item.queueActivity.site}</small>}{supervisorOnly&&supervisorAges.has(item.phone)&&<small className={styles.waitingBadge}>Sem resposta ao cliente • {chatWaitingLabel(supervisorAges.get(item.phone)!)}</small>}{<>{priority.urgent ? <small className={styles.urgentBadge}><AlertTriangle size={13} aria-hidden="true"/> Atenção • risco elétrico relatado</small> : priority.handoff ? <small className={styles.waitingBadge}><UserRound size={13} aria-hidden="true"/> A equipe precisa continuar</small> : priority.followUp ? <small className={styles.waitingBadge}><Bell size={13} aria-hidden="true"/> Cliente pediu retorno</small> : priority.waiting ? <small className={styles.waitingBadge}><MessageSquare size={13} aria-hidden="true"/> Aguardando resposta • {priority.waitingMinutes < 60 ? `${priority.waitingMinutes} min` : `${Math.floor(priority.waitingMinutes / 60)} h`}</small> : null}{priority.deliveryIssue && <small className={styles.urgentBadge}>{priority.deliveryIssue === "failed" ? "Falha no último envio" : "Envio sem confirmação"} • confira antes de reenviar</small>}</>}<small>{item.sector} • {item.stage}</small><span>{matchedText ? <MessageHighlight text={matchedText} ranges={messageMatches(matchedText, search)}/> : item.queueActivity?.subject || conversationMessageText(item.messages.at(-1)) || "Sem mensagens"}</span><small>{item.assignee ? `Responsável: ${item.assignee}` : "Aguardando responsável"}</small>{activeChatPin(item,queueClock) && <small className={styles.waitingBadge}>Fixada · {activeChatPin(item,queueClock)?.reason}</small>}{item.followUpTask?.status==="Pendente"&&<small className={overdueReturn(item,queueClock) ? styles.urgentBadge : styles.waitingBadge}>{overdueReturn(item,queueClock) ? "Retorno vencido" : "Retorno até"} • {stamp(item.followUpTask.dueAt)}</small>}</span></button>{answerButton(item,styles.queueDismiss,true)}</div>;
        })}
        {inboxChannel!=="email" && queue.hasMore && <button type="button" disabled={busy || olderQueueBusy} onClick={() => void loadOlderQueue()}>{olderQueueBusy ? "Carregando atendimentos…" : "Carregar mais atendimentos"}</button>}
      </div></aside>
      <section className={styles.conversation} aria-label="Conversa">{!chat ? <div className={styles.chatEmpty}><Inbox size={36} aria-hidden="true"/><span className={styles.eyebrow}>CENTRAL DE TRABALHO</span><h2>{selected?"Abrindo atendimento…":"Sua fila, em um só lugar"}</h2><p>{selected?"Aguarde o carregamento. Se houver falha, confira o aviso acima e selecione novamente a conversa.":"Selecione uma conversa para responder, consultar o cliente ou programar o próximo serviço."}</p>{!selected&&<><div className={styles.queueSummary} aria-label="Resumo dos atendimentos carregados"><article><strong>{queueSummary.waiting}</strong><span>Aguardando resposta</span></article><article><strong>{queueSummary.unassigned}</strong><span>Sem responsável</span></article><article><strong>{queueSummary.today}</strong><span>Atualizados hoje</span></article>{queue.actor.admin&&<article><strong>{loadedSlaBreaches}</strong><span>Fora do prazo de {responseTime} min</span></article>}</div><div className={styles.landingActions}>{queue.actor.admin&&loadedSlaBreaches>0&&<button type="button" className={styles.primaryCta} onClick={()=>{setSupervisorOnly(true);focusQueueSearch();}}>Ver {loadedSlaBreaches} fora do prazo <ChevronRight size={16} aria-hidden="true"/></button>}{nextChat?<button type="button" className={styles.primaryCta} onClick={()=>selectConversation(nextChat.chat.phone)}>Abrir próxima conversa <ChevronRight size={16} aria-hidden="true"/></button>:<button type="button" className={styles.primaryCta} onClick={()=>{focusQueueSearch();}}>Buscar conversa <Search size={16} aria-hidden="true"/></button>}{queue.actor.admin&&!queue.items.length?<button type="button" className={styles.secondaryCta} onClick={()=>setTab("Conexão")}>Configurar WhatsApp</button>:<button type="button" className={styles.secondaryCta} onClick={()=>setTab("CRM")}>Ver CRM</button>}</div><small>Indicadores dos registros carregados{queue.hasMore?" • há mais atendimentos para carregar":""}.</small></>}</div> : <>
        <header className={styles.chatHeader}><div className={styles.chatIdentity}><ContactAvatar name={chat.name} stableKey={chat.phone}/><div><h2>{chat.name || "Contato sem nome"}</h2><p>+{chat.phone} • {chat.sector} • {chat.assignee || "Sem responsável"}</p></div></div><div className={styles.chatHeaderActions}><button className={styles.claimAction} disabled={busy || !canWrite} onClick={() => void command("claim")}>Assumir atendimento</button>{answerButton(chat)}</div></header>
        {chat.optOut && <p className={styles.warning}>O cliente pediu a interrupção das mensagens. O envio está bloqueado.</p>}
        <details key={chat.phone} className={styles.threadTools}><summary>Ferramentas da conversa{searchingThread ? " · Busca ativa" : ""}</summary>
        <div className={styles.actions}><button type="button" onClick={() => setTab("Ações no sistema")}>Cadastro e agendamento</button><select aria-label="Etapa do atendimento" disabled={busy || !canWrite} value={chat.stage} onChange={event => void command("stage", { stage: event.target.value })}>{chatStages.map(item => <option key={item}>{item}</option>)}</select></div>
        
        <ChatTransferPanel key={companyId+":"+chat.phone+":"+chat.sector} chat={chat} actor={queue.actor}
          disabled={busy || !canWrite} now={queueClock} onTransfer={(action,extra)=>void command(action,extra)}/>

        {evidence&&<section className={styles.messageEvidence} aria-label="Evidências da conversa">
          <details><summary>Recebimento e envio</summary>
            <div className={styles.messageEvidenceGrid}>
              <article data-tone={evidence.incoming?"confirmed":"neutral"}>
                <small>ÚLTIMA ENTRADA</small>
                {evidence.incoming?<><b>Mensagem recebida no ProAR</b><time dateTime={evidence.incoming.at}>{stamp(evidence.incoming.at)}</time></>:<><b>Sem entrada registrada</b><span>Não é possível confirmar o recebimento com o histórico disponível.</span></>}
              </article>
              <article data-tone={evidence.outbound?.tone||"neutral"}>
                <small>ÚLTIMA TENTATIVA DE SAÍDA</small>
                {evidence.outbound&&evidence.outgoing?<><b>{evidence.outbound.label}</b><span>{evidence.outbound.detail}</span><time dateTime={evidence.outgoing.at}>{stamp(evidence.outgoing.at)}</time></>:<b>Sem saída registrada no histórico disponível</b>}
              </article>
            </div>
            {evidence.outboundPrecedesInbound&&<p>A última saída é anterior à última entrada e não corresponde a ela.</p>}
            {evidence.outgoing&&(evidence.outgoing.assistantNudge||evidence.outgoing.hoursNoticeFor)&&<p>A última saída foi um lembrete ou aviso, não uma resposta de atendimento.</p>}
          </details>
        </section>}
        <div role="search" aria-label="Busca nesta conversa">
          <label className={styles.searchField}><Search size={16}/><input type="search" aria-label="Buscar nesta conversa" placeholder="Buscar nesta conversa" value={threadQuery} onChange={event=>{setThreadQuery(event.target.value);setTargetKey("");}}/></label>
          <label>Mostrar no histórico <select value={threadVisibility} onChange={event => {
            setThreadVisibility(event.target.value as typeof threadVisibility);
            setLinkedMessage("");
            setTargetKey("");
          }}>
            <option value="all">Todas as mensagens</option>
            <option value="customer">Conversas com o cliente</option>
            <option value="internal">Notas e eventos internos</option>
          </select></label>
          <details><summary>Filtrar por data ou anexo</summary>
            <label>De <input type="date" value={messageFilters.from} onChange={event=>{setMessageFilters({...messageFilters,from:event.target.value});setTargetKey("");}}/></label>
            <label>Até <input type="date" value={messageFilters.to} onChange={event=>{setMessageFilters({...messageFilters,to:event.target.value});setTargetKey("");}}/></label>
            <label>Tipo <select value={messageFilters.media} onChange={event=>{setMessageFilters({...messageFilters,media:event.target.value});setTargetKey("");}}><option value="">Todos</option><option value="foto">Foto</option><option value="áudio">Áudio</option><option value="vídeo">Vídeo</option><option value="documento">Documento</option></select></label>
            <label>Remetente da equipe <input value={messageFilters.sender} maxLength={100} onChange={event => {setMessageFilters({...messageFilters,sender:event.target.value});setTargetKey("");}} placeholder="Usuário que enviou"/></label>
            <button type="button" onClick={()=>{setMessageFilters(emptyMessageFilters);setTargetKey("");}}>Limpar filtros</button>
          </details>
          {invalidDates && <p role="alert">A data inicial deve vir antes da final ou ser igual a ela.</p>}
          {searchingThread && !invalidDates && <div><span role="status">{activeKey ? (hitIndex+1)+" de "+hitKeys.length+" mensagens" : "Nenhuma mensagem encontrada"}</span>{" "}
            <button type="button" disabled={hitIndex<=0} onClick={()=>{setLinkedMessage("");setTargetKey(hitKeys[hitIndex-1]);}}>Anterior</button>{" "}
            <button type="button" disabled={!activeKey || hitIndex>=hitKeys.length-1} onClick={()=>{setLinkedMessage("");setTargetKey(hitKeys[hitIndex+1]);}}>Próxima</button></div>}
        </div>
        </details>
        {linkedMessage && !linkedMessageFound && <p role="status">A mensagem do link não está no histórico disponível desta conversa.</p>}
        {linkStatus && <p role="status">{linkStatus}</p>}
        <div className={styles.messages} ref={threadPanel} onScroll={event => {
          if (event.currentTarget.scrollTop <= 24 && !searchingThread && !linkedMessageFound) revealOlderMessages();
        }}>{messageWindow.hidden > 0 && <div><small>{messageWindow.hidden} mensagens anteriores nesta visualização.</small><button type="button" onClick={revealOlderMessages}>Mostrar mensagens anteriores</button></div>}{!visibleThread.length && <p>Sem mensagens nesta visualização.</p>}{messageWindow.items.map((item,index) => {
          const quoted = item.replyToId ? quotedMessages.get(item.replyToId) : undefined;
          const day=threadDate(item.at,threadDay);
          const previousDay=index>0?threadDate(messageWindow.items[index-1].at,threadDay):"";
          return <Fragment key={`${item.direction}-${item.id}`}>{day&&day!==previousDay&&<div className={styles.threadDay}><time dateTime={item.at}>{day}</time></div>}<article id={"proar-chat-msg-"+item.direction+"-"+item.id} aria-current={scrollMessageKey === item.direction+"-"+item.id ? "true" : undefined} className={item.direction === "in" ? styles.incoming : item.direction === "out" ? styles.outgoing : item.direction === "note" ? styles.note : styles.event}><small>{item.direction === "in" ? chat.name : item.direction === "note" ? `Nota interna • ${item.actor}` : item.actor || "Sistema"}</small>
          {quoted && quoted !== item && <blockquote>
            <b>{quoted.direction === "in" ? chat.name : quoted.actor || "Equipe"}</b>
            <p>{conversationMessageText(quoted) || "Mensagem"}</p>
            <button type="button" onClick={()=>{
              const key = quoted.direction+"-"+quoted.id;
              setLinkedMessage(key);
              document.getElementById("proar-chat-msg-"+key)?.scrollIntoView({block:"nearest"});
            }}>Ir à mensagem citada</button>
          </blockquote>}
          {item.replyToId && !quoted && <small>Mensagem citada fora do histórico disponível</small>}
          <p>{(() => {
          const ranges = threadHits.get(item.direction+"-"+item.id);
          const text = conversationMessageText(item);
          return <MessageHighlight text={text} ranges={ranges}/>;
        })()}</p>{item.automationReason && <aside className={styles.automationReason} aria-label="Motivo da automação"><strong>Automação executada: {item.automationReason.flowName}</strong><span>Regra: {item.automationReason.matchMode==="all"?"todas as palavras":"qualquer palavra"} · Termos reconhecidos: {item.automationReason.matchedKeywords.join(", ")}</span><span>Setor recebido: {item.automationReason.sector} · Encaminhado para: {item.automationReason.routedSector||"setor mantido"} · Etapa: {item.automationReason.routedStage||"etapa mantida"}{item.automationReason.appliedTags?.length?" · Etiquetas: "+item.automationReason.appliedTags.join(", "):""}</span></aside>}{item.mediaFileName && <small>Arquivo: {(() => {
          const name = item.mediaFileName;
          const ranges = threadHits.has(item.direction+"-"+item.id) ? messageMatches(name, threadQuery) : undefined;
          return <MessageHighlight text={name} ranges={ranges}/>;
        })()}</small>}{item.mediaKind && attachmentProviderId(item) && <ReceivedAttachment key={JSON.stringify([companyId,chat.phone,item.id])} companyId={companyId} phone={chat.phone} id={item.id} kind={item.mediaKind}/>}{item.budgetDocument && item.direction === "out" && <a href={"/api/atendimento/acoes?" + new URLSearchParams({contextPhone: chat.phone, archivedBudgetPdf: item.id})} download>Baixar PDF do histórico</a>}{queue.actor.admin && companyId==="polartech-principal" && settings?.botTestPhone===chat.phone && item.direction==="in" && item.pilotTurn && (item.mediaKind==="foto"||item.mediaKind==="áudio") && Date.parse(item.at)>Date.parse("2026-11-25T23:33:00Z") && queueClock<Date.parse("2026-11-26T23:33:00Z") && queueClock-Date.parse(item.at)<7200000 && !chat.mediaTrial?.[item.mediaKind] && <div>{mediaSelection?.id===item.id&&mediaSelection.phone===chat.phone ? <><p>Confirme apenas se este é o arquivo autorizado para o teste, sem dados de clientes. O arquivo será enviado à OpenAI e o resultado aparece só nesta tela.</p><button type="button" disabled={busy} onClick={()=>void runMediaTrial(item.id,chat.phone)}>Confirmar arquivo de teste</button><button type="button" disabled={busy} onClick={()=>setMediaSelection(null)}>Voltar</button></> : <button type="button" disabled={busy} onClick={()=>setMediaSelection({id:item.id,phone:chat.phone})}>{item.mediaKind==="foto"?"Testar foto com OpenAI":"Testar áudio com OpenAI"}</button>}</div>}{mediaResult?.id===item.id&&mediaResult.phone===chat.phone&&<p role="status">Resultado para revisão: {mediaResult.text}</p>}<time dateTime={item.at}>{stamp(item.at)}{item.direction === "in" ? " • Recebida" : item.direction === "out" ? ` • ${outgoingEvidence(item).label}` : item.status ? ` • ${statusLabel(item.status)}` : ""}</time><button type="button" onClick={()=>void copyMessageLink(chat.phone,item.direction+"-"+item.id)}>Copiar link interno</button>{canWrite && !chat.optOut && canQuoteCustomerMessage(item) && <button type="button" disabled={busy} onClick={() => {
          setQuote({ companyId: chat.companyId, phone: chat.phone, id: item.id });
          setNote(false);
          document.getElementById("chat-message")?.focus();
        }}>Responder citando</button>}
        {item.direction==="note" && <>
          {partStates.get(item.id) === "waiting" && <button type="button" disabled={!canWrite || busy} onClick={()=>void command("partArrived",{sourceNoteId:item.id})}>Registrar chegada da peça</button>}
          {partStates.get(item.id) === "arrived" && <button type="button" disabled={!canWrite || busy} onClick={()=>void command("partArrivalSeen",{sourceNoteId:item.id})}>Confirmar ciência da chegada</button>}
          {item.complaint && !closedComplaints.has(item.id) && <details>
            <summary>Preparar resposta à reclamação</summary>
            {([false,true] as const).map(detailed => {
              const reply = complaintDraft(item.complaint!.category,detailed);
              return reply && <div key={String(detailed)}><p>{reply}</p><button type="button" disabled={!canWrite || busy || note || chat.optOut} onClick={()=>insertQuickReply(reply)}>Inserir versão {detailed ? "detalhada" : "curta"} no rascunho</button></div>;
            })}
          </details>}
          {item.complaint && !closedComplaints.has(item.id) && <ComplaintClosureForm disabled={!canWrite || busy} save={(cause,costCents)=>command("closeComplaint",{sourceNoteId:item.id,complaint:{cause,costCents}})}/>}
          {complaintUpdates.has(item.id) && <button type="button" disabled={!canWrite || busy} onClick={()=>void command("completeComplaintUpdate",{sourceNoteId:item.id})}>Marcar atualização como feita</button>}
          {item.internalReplyTo && <button type="button" onClick={()=>{
            const key="note-"+item.internalReplyTo;
            setLinkedMessage(key);
            document.getElementById("proar-chat-msg-"+key)?.scrollIntoView({block:"nearest"});
          }}>Ver nota original</button>}
          <button type="button" disabled={!canWrite || busy} onClick={()=>{
            setNoteReply({id:item.id,phone:chat.phone,companyId});setNote(true);
            document.getElementById("chat-message")?.focus();
          }}>Responder à equipe</button>
          <button type="button" disabled={!canWrite || busy || chat.followUpTask?.status==="Pendente"} onClick={()=>{
            setFollowUpSource(item.id);setFollowUpNote(item.text.trim().slice(0,300));
            setContextTab("Tarefa");setAssistantOpen(true);setMobilePane("ficha");
          }}>Criar tarefa da nota</button>
        </>}
        {canRetryChatMessage(chat, queue.actor, item) && <button type="button" disabled={busy} onClick={() => {
          if (window.confirm("Reenviar esta mensagem ao cliente?")) void command("retrySend", { messageId: item.id });
        }}>Reenviar mensagem com falha</button>}</article></Fragment>;
        })}</div>
        <div className={`${styles.composer} ${note?styles.composerNote:""} ${expandedComposer?styles.composerExpanded:""}`}><div className={styles.actions}><button type="button" data-compose-mode="message" aria-pressed={!note} onClick={() => setNote(false)}><MessageSquare size={14}/> Mensagem ao cliente</button><button type="button" data-compose-mode="note" aria-pressed={note} onClick={() => setNote(true)}><StickyNote size={14}/> Nota interna</button></div>{note && <ComplaintForm key={companyId+":"+chat.phone} disabled={busy || !canWrite} save={complaint=>command("complaint",{complaint})}/>}{note && chat.intake && <button type="button" disabled={!canWrite || busy} onClick={() => {
          const summary = intakeHandoffSummary(chat.intake);
          if (!summary) { setFeedback("A ficha ainda não tem dados de triagem."); return; }
          const combined = text.trim() ? text + "\n\n" + summary : summary;
          if (combined.length > 3000) { setFeedback("Reduza a nota antes de inserir o resumo da triagem."); return; }
          setText(combined);
          document.getElementById("chat-message")?.focus();
        }}>Inserir resumo da triagem na nota</button>}{!note && <GuidedIntake draft={text} key={companyId+":"+chat.phone} intake={chat.intake} disabled={!canWrite||busy||chat.optOut} insert={question=>insertQuickReply(question)}/>}{!note && <details className={styles.replyTools}><summary>Respostas rápidas</summary>
          <label>Buscar respostas rápidas<input type="search" placeholder="Texto ou atalho" value={quickReplyQuery}
            onChange={event=>setQuickReplyQuery(event.target.value)}/></label>
          <div className={styles.quickReplies} role="group" aria-label="Inserir resposta completa">
            {visibleQuickReplies.length === 0 && <small role="status">Nenhuma resposta encontrada.</small>}
            {groupQuickRepliesByService(visibleQuickReplies).map(group=><fieldset key={group.service}><legend>{group.service}</legend>{group.replies.map(reply=><button type="button" key={reply.shortcut} title={reply.text}
              disabled={!canWrite||busy||chat.optOut} onClick={()=>insertQuickReply(reply.text,reply.shortcut)}>{reply.shortcut}</button>)}</fieldset>)}
          </div>
          {clarification && <button type="button" disabled={!canWrite||busy||chat.optOut} title={clarification} onClick={()=>insertQuickReply(clarification)}>
            Inserir pergunta sugerida
          </button>}
          <details key={companyId+":"+chat.phone}><summary>Inserir trecho de uma resposta</summary>
            <label>Modelo<select value={selectedQuickReply?.shortcut || ""} onChange={event=>setQuickReplyShortcut(event.target.value)}>
              <option value="">Selecione um modelo</option>
              {groupQuickRepliesByService(quickReplies).map(group=><optgroup key={group.service} label={group.service}>{group.replies.map(reply=><option key={reply.shortcut} value={reply.shortcut}>{reply.shortcut}</option>)}</optgroup>)}
            </select></label>
            {selectedQuickReply && <QuickReplyExcerpt key={selectedQuickReply.shortcut} text={selectedQuickReply.text}
              disabled={!canWrite||busy||chat.optOut} onInsert={value=>insertQuickReply(value, selectedQuickReply.shortcut)}/>}
          </details>
        </details>}{!note && quotedCustomerMessage && <blockquote>
          <b>Respondendo a {chat.name || "cliente"}</b>
          <p>{quotedCustomerMessage.text.slice(0, 160)}</p>
          <button type="button" disabled={busy} onClick={() => setQuote(null)}>Remover citação</button>
        </blockquote>}<div className={styles.composerControls}><button type="button" aria-controls="chat-message" aria-expanded={expandedComposer} onClick={() => setExpandedComposer(value => !value)}>{expandedComposer ? "Reduzir área de redação" : "Ampliar área de redação"}</button></div>
        {note && noteReply?.phone===chat.phone && noteReply.companyId===companyId && <p role="status">
          Respondendo a uma nota interna <button type="button" onClick={()=>setNoteReply(null)}>Remover vínculo</button>
        </p>}
        {otherReply && <p className={styles.composerNotice} role="status">A equipe registrou outra resposta às {stamp(otherReply.at)} enquanto você escrevia. Confira o histórico antes de enviar.</p>}
        {incompleteTemplate && <p className={styles.composerNotice} role="status">Preencha antes de enviar: {pendingReplyFields.map(field => `[${field}]`).join(", ")}.</p>}
        {missingAttachment && <p className={styles.composerNotice} role="status">O texto menciona um anexo. Esta resposta envia somente texto. Abra Foto, vídeo ou áudio para anexar o arquivo.</p>}
        <label className={styles.srOnly} htmlFor="chat-message">{note ? "Nota interna" : "Mensagem ao cliente"}</label><textarea id="chat-message" onKeyDown={event=>{if(event.key==="Tab"&&!note&&canWrite&&!busy&&!chat.optOut){const reply=quickReplies.find(item=>item.shortcut===text.trim().toLowerCase());if(reply){event.preventDefault();insertQuickReply(reply.text,reply.shortcut);}}}} value={text} maxLength={3000} onChange={event => setText(event.target.value)} placeholder={note ? "Observação visível somente para a equipe" : "Sua assinatura será adicionada pelo ProAR"}/>{!note && text.trim() && <details><summary>Prévia do texto ao cliente</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{formatOutgoingReply(chatSignature(queue.actor), text)}</pre></details>}{!note&&<ChatReplyAssistant key={`${companyId}:${chat.phone}`} phone={chat.phone} companyId={companyId} draft={text} disabled={!canWrite||busy||chat.optOut} canRemember={queue.actor.admin} onApply={setText} onOpenSettings={()=>setTab("Assistente local")}/>}{!note && canWrite && !chat.optOut && <MediaUpload key={chat.companyId+":"+chat.phone} phone={chat.phone} companyId={chat.companyId}/>}<div className={styles.sendBar}>{!note&&<a className={styles.attachmentLink} href={`https://wa.me/${chat.phone}`} target="_blank" rel="noopener noreferrer">Anexos no WhatsApp</a>}<small>{note ? "NOTA INTERNA • Não será enviada ao WhatsApp" : `WhatsApp · +${chat.phone} · ${queue.actor.displayName}`}</small><button disabled={busy || !canWrite || !text.trim() || (!note && chat.optOut) || incompleteTemplate} onClick={() => void command(note ? (noteReply?.phone===chat.phone && noteReply.companyId===companyId?"replyNote":"note") : "send", { text, ...(note && noteReply?.phone===chat.phone && noteReply.companyId===companyId ? {sourceNoteId:noteReply.id} : {}), ...(!note && quotedCustomerMessage ? { quoteId: quotedCustomerMessage.id } : {}) })}>{note ? <StickyNote size={15}/> : <Send size={15}/>} {busy ? "Salvando…" : note ? "Salvar nota" : "Enviar resposta"}</button></div></div>
      </>}</section>
      <aside id="proar-chat-context" className={`${styles.assistant} ${!assistantOpen?styles.assistantCollapsed:""}`} aria-label="Contexto do atendimento"><div className={styles.assistantTitle}><button type="button" className={styles.assistantToggle} aria-label={assistantOpen?"Recolher painel lateral":"Expandir painel lateral"} aria-expanded={assistantOpen} onClick={()=>setAssistantOpen(value=>!value)}><PanelRight size={19}/></button><div><h2>Contexto do atendimento</h2><span>Cliente, serviços e próxima ação</span></div></div><nav className={styles.detailTabs} aria-label="Painel de contexto">{([{label:"Detalhes",icon:Info},{label:"Histórico",icon:History},{label:"Anotações",icon:StickyNote}] as const).map(({label,icon:Icon})=><button key={label} type="button" aria-pressed={detailView===label} onClick={()=>setDetailView(label)}><Icon size={15} aria-hidden="true"/>{label}</button>)}</nav><div hidden={detailView!=="Detalhes"} className={styles.detailContent}><nav className={styles.contextTabs} hidden={!chat} aria-label="Informações do atendimento">{(["Cliente","OS e agenda","Assistente","Tarefa"] as const).map(item=><button key={item} aria-pressed={contextTab===item} onClick={()=>setContextTab(item)}>{item==="Cliente"?<UserRound size={14} aria-hidden="true"/>:item==="OS e agenda"?<CalendarDays size={14} aria-hidden="true"/>:item==="Assistente"?<Bot size={14} aria-hidden="true"/>:<Bell size={14} aria-hidden="true"/>}{item}</button>)}</nav>{chat?<><dl className={styles.selectedDetails}>{([{icon:UserRound,label:"Cliente",value:chat.name||"Contato sem nome"},{icon:MessageSquare,label:"Canal",value:"WhatsApp"},{icon:Tag,label:"Tags",value:chat.tags?.join(", ")||"Sem tags"},{icon:Bell,label:"Lembretes",value:chat.followUpTask?.status==="Pendente"?chat.followUpTask.note:"Nenhum retorno pendente"},{icon:UsersRound,label:"Responsável",value:chat.assignee||"Não atribuído"},{icon:Flag,label:"Status",value:chat.stage}]).map(({icon:Icon,label,value})=><div key={label}><dt><Icon size={16} aria-hidden="true"/>{label}</dt><dd>{value}</dd></div>)}</dl><div className={styles.contextQuick}><button type="button" disabled={!canWrite||busy} onClick={()=>{setContextTab("Tarefa")}}><Bell size={17} aria-hidden="true"/> Lembrete</button>{answerButton(chat)}<button type="button" disabled={!canWrite||busy} onClick={()=>{setContextTab("Cliente");setMobilePane("conversa");document.querySelector<HTMLDetailsElement>("."+styles.threadTools)?.setAttribute("open","");}}><ArrowRightLeft size={17} aria-hidden="true"/> Transferir</button></div><section hidden={contextTab!=="Cliente"} className={styles.contextPanel} aria-label="Cliente do atendimento"><div className={styles.chatIdentity}><ContactAvatar name={chat.name} stableKey={chat.phone}/><strong>{chat.name || "Contato sem nome"}</strong></div><ChatdeskCustomerContext key={`${companyId}:${chat.phone}`} companyId={companyId} phone={chat.phone} site={chat.intake?.site} preference={chat.intake?.preference} onAction={()=>setTab("Ações no sistema")} onScheduleWaiting={draft=>{setWaitingAppointment({...draft,companyId,phone:chat.phone});setTab("Ações no sistema");}} onInsertVisit={insertVisitDraft}/></section><section hidden={contextTab!=="OS e agenda"} className={styles.contextPanel} aria-label="OS e agenda do atendimento"><h3>Serviços e agendamento</h3><ChatdeskAgendaAvailability onInsertOffer={insertVisitDraft} key={companyId+':'+chat.phone} companyId={companyId} phone={chat.phone}/><button onClick={()=>setTab("Ações no sistema")}>Consultar, cadastrar ou agendar</button><details><summary>Rascunho da solicitação de OS</summary><p>{draft?.client} • +{draft?.phone}</p><pre>{draft?.symptoms}</pre><p>{draft?.notes}</p></details><label>Vincular OS existente<input value={orderId} maxLength={80} onChange={event => setOrderId(event.target.value)} placeholder="Número da OS"/></label><button disabled={busy || !canWrite || !orderId.trim()} onClick={() => void command("linkOrder", { orderId })}>Vincular OS</button>{chat.orderId && <p>OS vinculada: <b>{chat.orderId}</b></p>}</section><section hidden={contextTab!=="Assistente"} className={styles.contextPanel} aria-label="Assistente do atendimento"><span className={styles.badge}>ASSISTENTE LOCAL</span><strong>{assistant.sector}{assistant.urgent ? " • Atenção prioritária" : ""}</strong><p>{assistant.reason}</p>{assistant.mixed && <p>A mensagem envolve mais de um setor. Confira antes de transferir.</p>}<blockquote>{assistant.reply}</blockquote><button disabled={!canWrite} onClick={() => { setNote(false); updateDraft(chat.phone,false,assistant.reply); setMobilePane("conversa"); }}>Usar sugestão na resposta</button><p>São sugestões por regras, sem diagnóstico técnico automático.</p>{chat.intake && <div aria-label="Ficha do atendimento"><h3>Ficha do atendimento</h3>{chat.intake.urgent&&<p role="status"><strong>Prioridade técnica:</strong> foi relatado possível risco.</p>}{!!chat.intake.intents?.length&&<p><strong>Assuntos:</strong> {chat.intake.intents.join(", ")}.</p>}<dl>{([
  ["Serviço",chat.intake.service],["Retorno informado",chat.intake.serviceReturn],["Problema relatado",chat.intake.symptom],["Funcionamento informado",chat.intake.operatingSymptom],["Vazamento relatado",chat.intake.leakReport],["Frequência do problema",chat.intake.faultFrequency],["Código de erro informado",chat.intake.errorCode],["Desde quando",chat.intake.since],["Município",chat.intake.city],["Bairro",chat.intake.district],["Unidade",chat.intake.site],["Endereço",chat.intake.address],["Sala ou setor",chat.intake.room],["Autorização de entrada",chat.intake.entryPermission],["Horário de acesso informado",chat.intake.siteHours],["Quantidade informada",chat.intake.applianceCount],["Acesso à etiqueta",chat.intake.labelInaccessible ? "Inacessível segundo o cliente" : undefined],["Equipamento",chat.intake.appliance],["Capacidade",chat.intake.capacity],["Tubulação de cobre",chat.intake.infrastructure],["Período indicado",chat.intake.preference],["Anexo recebido",chat.intake.media]
] as const).filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{chat.intake.lastQuestion&&<p><strong>Última pergunta:</strong> {chat.intake.lastQuestion}</p>}{!!chat.intake.responses?.length&&<details><summary>Respostas recentes aceitas pelo WhatsApp</summary><ul>{chat.intake.responses.map((answer,index)=><li key={answer.at+":"+index}>{answer.text}</li>)}</ul></details>}{chat.intake.pending.length>0&&<p><strong>Dados que faltam:</strong> {chat.intake.pending.join(", ")}.</p>}<p>Dados informados na conversa, ainda sujeitos à conferência da equipe.</p></div>}<p role="status">{chat.optOut ? "Automação bloqueada a pedido do cliente."
  : chat.stage === "Concluído" ? "Atendimento concluído."
  : chat.botPaused ? "Assistente pausado nesta conversa."
  : queue.settings.botEnabled ? "Assistente liberado nesta conversa." : "Assistente desativado na configuração da empresa."}</p>
        {chat.botPaused && <p>A liberação remove o responsável atual e vale para novas mensagens elegíveis.</p>}
        <button type="button" disabled={!canWrite || busy || Boolean(chat.assignee && chat.assignee !== queue.actor.username && !queue.actor.admin)
          || (chat.botPaused && (chat.optOut || chat.stage === "Concluído"))} onClick={() => {
          if (chat.botPaused && chat.assignee && !window.confirm("Liberar o assistente e remover o responsável atual?")) return;
          void command("bot", { paused: !chat.botPaused });
        }}>{chat.botPaused ? "Liberar para assistente" : "Pausar assistente"}</button>
        <details>
          <summary>Histórico de automações desta conversa</summary>
          {(() => {
            const entries = chatAutomationHistory(chat.messages);
            if (!entries.length) return <p>Nenhuma ação automática ou mudança do assistente registrada.</p>;
            return <ol className={styles.automationHistory}>{entries.map(message => (
              <li key={message.direction + "-" + message.id}>
                <time dateTime={message.at}>{stamp(message.at)}</time>
                {message.automationReason && <strong>{message.automationReason.flowName}</strong>}
                <small>{chatAutomationEvidence(message)}</small>
                <p>{message.text}</p>
              </li>
            ))}</ol>;
          })()}
        </details>{chat.optOut && queue.actor.admin && <details><summary>Registrar nova autorização do cliente</summary><label>Como o cliente autorizou a retomada?<textarea value={consentReason} maxLength={500} onChange={event => setConsentReason(event.target.value)}/></label><button disabled={busy || consentReason.trim().length < 10} onClick={() => void command("consent", { text: consentReason })}>Registrar autorização e manter assistente pausado</button></details>}</section><section hidden={contextTab!=="Tarefa"} className={styles.contextPanel} aria-label="Tarefa de retorno">
          <details key={chat.phone}><summary>Fixar conversa</summary>
            {pin && <p>{pin.reason} · Até {stamp(pin.until)}</p>}
            <form className={styles.followUpForm} onSubmit={event=>{
              event.preventDefault();
              const due = new Date(pinDue);
              if (Number.isFinite(due.getTime())) void command("pin", { text: pinReason, dueAt: due.toISOString() });
            }}>
              <label>Motivo<input required minLength={3} maxLength={200} value={pinReason} onChange={event=>setPinReason(event.target.value)}/></label>
              <label>Fixar até<input type="datetime-local" required value={pinDue} onChange={event=>setPinDue(event.target.value)}/></label>
              <button type="submit" disabled={busy || !canWrite || chat.stage === "Concluído" || !pinDue || pinReason.trim().length < 3 || Boolean(chat.assignee && !queue.actor.admin && chat.assignee !== queue.actor.username)}>Salvar fixação</button>
              {pin && <button type="button" disabled={busy || !canWrite || Boolean(chat.assignee && !queue.actor.admin && chat.assignee !== queue.actor.username)} onClick={()=>void command("unpin")}>Desafixar</button>}
            </form>
          </details>
          <details key={"snooze:" + chat.phone}><summary>Adiar conversa</summary>
            {chat.snoozedUntil && isChatSnoozed(chat, queueClock) && <p>Adiada até {stamp(chat.snoozedUntil)}</p>}
            <form className={styles.followUpForm} onSubmit={event => {
              event.preventDefault();
              const due = new Date(snoozeDue);
              if (Number.isFinite(due.getTime())) void command("snooze", { dueAt: due.toISOString() });
            }}>
              <label>Voltar à fila em<input type="datetime-local" required value={snoozeDue} onChange={event => setSnoozeDue(event.target.value)}/></label>
              <button type="submit" disabled={busy || !canWrite || chat.stage === "Concluído" || !snoozeDue || Boolean(chat.assignee && !queue.actor.admin && chat.assignee !== queue.actor.username)}>Adiar</button>
              {isChatSnoozed(chat, queueClock) && <button type="button" disabled={busy || !canWrite || Boolean(chat.assignee && !queue.actor.admin && chat.assignee !== queue.actor.username)} onClick={() => void command("resume")}>Voltar à fila agora</button>}
            </form>
          </details>
          <ShiftHandoffPanel key={companyId+":"+chat.phone} chat={chat}
            disabled={!canWrite || busy || chat.stage==="Concluído" || Boolean(chat.assignee && chat.assignee!==queue.actor.username && !queue.actor.admin)}
            onSave={values=>command("shiftHandoff",values)}/>
          <h3>Próximo passo</h3><p>A tarefa pode ficar com você ou com a equipe do setor atual.</p>
          {chat.followUpTask?.status==="Pendente" ? <article className={styles.followUpTaskCard} data-status="pending">
            <span className={styles.badge}>RETORNO PENDENTE</span><strong>{chat.followUpTask.note}</strong>
            <small>Prazo: {stamp(chat.followUpTask.dueAt)}</small><small>Responsável: {chat.followUpTask.ownerName}</small>
            <button type="button" disabled={!canWrite||busy||(!queue.actor.admin&&chat.followUpTask.ownerUsername!==queue.actor.username&&chat.followUpTask.ownerUsername!=="team:"+chat.sector)} onClick={()=>void command("completeFollowUp")}>Concluir tarefa</button>
          </article> : <form className={styles.followUpForm} onSubmit={event=>{event.preventDefault();if(!followUpDue||!followUpNote.trim())return;void command("followUp",{dueAt:new Date(followUpDue).toISOString(),text:followUpNote.trim(),taskOwner:followUpOwner,sourceNoteId:followUpSource});}}>
            {chat.followUpTask?.status==="Concluída"&&<p>Último retorno concluído em {chat.followUpTask.completedAt?stamp(chat.followUpTask.completedAt):"data não informada"}.</p>}
            {followUpSource&&<p>Vinculada à nota interna selecionada. <button type="button" onClick={()=>setFollowUpSource("")}>Remover vínculo</button></p>}
            <label>Responsável<select value={followUpOwner} onChange={event=>setFollowUpOwner(event.target.value)}>
              <option value="self">Eu</option><option value="sector">Equipe {chat.sector}</option>
            </select></label>
            <label>Data e horário<input type="datetime-local" required value={followUpDue} onChange={event=>setFollowUpDue(event.target.value)}/></label>
            <label>O que precisa ser feito?<textarea required minLength={3} maxLength={300} value={followUpNote} onChange={event=>setFollowUpNote(event.target.value)} placeholder="Ex.: Retornar após enviar o orçamento"/></label>
            <small>O prazo aparece na fila e o responsável pode concluir por esta conversa.</small>
            <button type="submit" disabled={!canWrite||busy||!followUpDue||followUpNote.trim().length<3}>Criar tarefa de retorno</button>
          </form>}
        </section></>:<div className={styles.assistantEmpty}><section className={styles.contextIdle}><span className={styles.contextIdleIcon}><MousePointer2 size={27} aria-hidden="true"/></span><h3>Nenhuma conversa selecionada</h3><p>Abra uma conversa da fila para visualizar as informações e ações disponíveis.</p><dl>{([{icon:UserRound,label:"Cliente"},{icon:MessageSquare,label:"Canal"},{icon:Tag,label:"Tags"},{icon:Bell,label:"Lembretes"},{icon:UsersRound,label:"Responsável"},{icon:Flag,label:"Status do atendimento"}]).map(({icon:Icon,label})=><div key={label}><dt><Icon size={16} aria-hidden="true"/>{label}</dt><dd>—</dd></div>)}</dl><h3><Zap size={17} aria-hidden="true"/> Ações rápidas</h3><div className={styles.contextQuick}><button type="button" disabled><ArrowRightLeft size={19} aria-hidden="true"/> Transferir</button><button type="button" disabled><Check size={19} aria-hidden="true"/> Marcar respondida</button><button type="button" disabled><CalendarDays size={19} aria-hidden="true"/> Lembrete</button></div></section></div>}</div>{detailView!=="Detalhes"&&<section className={styles.detailHistory}><h3>{detailView==="Histórico"?"Histórico da conversa":"Anotações internas"}</h3>{!chat?<p>Selecione uma conversa para consultar os registros.</p>:<>{detailView==="Histórico" && <details><summary>Documentos de saída no histórico carregado ({documents.length})</summary>{documents.length ? documents.map(doc=><article key={doc.id}><strong>{doc.name}</strong><small>{doc.fileType ? 'Formato: ' + doc.fileType : 'Formato não informado'}</small>{doc.budgetVersion && <small title={doc.budgetVersion}>ID da versão: {doc.budgetVersion.slice(0,12)}</small>}<small>{stamp(doc.at)} · {doc.evidence.label}</small><p>{doc.evidence.detail}</p></article>) : <p>Nenhuma saída de documento neste histórico.</p>}</details>}{chat.messages.filter(item=>detailView==="Anotações"?item.direction==="note":item.direction!=="note").slice(-30).reverse().map(item=><article key={item.direction+":"+item.id}><small>{stamp(item.at)} · {item.actor||item.direction}</small><p>{item.text||"Sem texto"}</p></article>)}{!chat.messages.some(item=>detailView==="Anotações"?item.direction==="note":item.direction!=="note")&&<p>Nenhum registro carregado.</p>}{detailView==="Anotações"&&<button type="button" disabled={!canWrite} onClick={()=>{setNote(true);setMobilePane("conversa");}}>Adicionar nota interna</button>}</>}</section>}</aside>
    </div></>}
    {queue && tab === "CRM" && <ChatCrmPipeline key={companyId+":"+queue.actor.username} companyId={companyId} onOpenConversation={phone=>{selectConversation(phone);setTab("Atendimentos");}}>
      <details className={styles.crmConversationStages}><summary>Etapas internas da conversa</summary><p>Arrastar aqui altera apenas a triagem do atendimento, não o orçamento nem a OS.</p><div className={styles.kanban}>{chatStages.map(stage => <section key={stage} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const phone = event.dataTransfer.getData("text/plain"); if (phone) void moveCrmStage(phone, stage); }}><h3>{stage} <small>{queue.items.filter(item => item.stage === stage).length}</small></h3>{queue.items.filter(item => item.stage === stage).map(item => { const priority = chatQueuePriority(item, queueClock); const lastMessage = item.messages.at(-1); const canMove = queue.actor.admin || queue.actor.writeSectors.includes(item.sector); return <button key={item.phone} draggable={canMove} onDragStart={event => { event.dataTransfer.setData("text/plain", item.phone); event.dataTransfer.effectAllowed = "move"; }} onClick={() => { selectConversation(item.phone); setTab("Atendimentos"); }}><b>{item.name}</b><small>{item.sector} • {priority.waiting ? `Aguardando ${priority.waitingMinutes < 60 ? `${priority.waitingMinutes} min` : `${Math.floor(priority.waitingMinutes / 60)} h`}` : "Em dia"}</small><span>{lastMessage?.text || "Sem mensagens"}</span><small>{item.assignee ? `Responsável: ${item.assignee}` : "Aguardando responsável"}</small><small>{item.orderId ? `OS ${item.orderId}` : "Sem OS vinculada"}</small></button>})}</section>)}</div>{queue.hasMore && <button onClick={() => void loadQueue(queue.nextOffset)}>Carregar mais cartões</button>}</details>
    </ChatCrmPipeline>}
    {queue && tab === "Ações no sistema" && <ChatdeskSystemActions key={companyId+":"+(chat?.phone||"")} companyId={companyId} phone={chat?.phone} name={chat?.name} intake={chat?.intake} waitingAppointment={waitingAppointment?.companyId===companyId && waitingAppointment?.phone===chat?.phone ? waitingAppointment : null}/>}
    {queue?.actor.admin && tab === "Lembretes" && <section className={styles.panel}><span className={styles.badge}>MONITORAMENTO OPERACIONAL</span><h2>Qualidade do atendimento</h2><SupervisionIndicators items={queue.items} now={queueClock} open={phone=>{selectConversation(phone);setTab("Atendimentos");}}/><div className={styles.contextStats}><span>Aguardando resposta: <b>{queueSummary.waiting}</b></span><span>Sem responsável: <b>{queueSummary.unassigned}</b></span><span>Falhas de entrega na fila: <b>{queue.items.filter(item=>chatQueuePriority(item,queueClock).deliveryIssue).length}</b></span><span>Atualizados hoje: <b>{queueSummary.today}</b></span></div><p>Indicadores das conversas carregadas e autorizadas; não representam toda a base. Aceitação pelo WhatsApp não confirma entrega.</p><button type="button" onClick={()=>{setTab("Atendimentos");setWorkFilter("delivery");}}>Ver problemas de envio</button><button type="button" onClick={()=>{setTab("Atendimentos");setWorkFilter("unassigned");}}>Ver sem responsável</button></section>}
    {queue?.actor.admin && tab === "Lembretes" && <section className={styles.panel}><h2>Histórico de mensagens e lembretes</h2><p>Tentativas registradas exclusivamente nesta empresa. Aceitação pelo servidor não comprova entrega.</p><div className={styles.historyFilters}><label>Telefone<input type="search" value={historyFilter} onChange={event => setHistoryFilter(event.target.value)} placeholder="Filtrar destinatário"/></label><label>Data<input type="date" value={historyDate} onChange={event => setHistoryDate(event.target.value)}/></label><button type="button" onClick={() => { setHistoryFilter(""); setHistoryDate(""); }}>Limpar filtros</button></div>{!filteredHistory.length && <p>{queue.history.length ? "Nenhum registro corresponde aos filtros." : "Nenhuma tentativa registrada."}</p>}<div className={styles.tableWrap}><table><thead><tr><th>Data</th><th>Destinatário</th><th>Estado</th><th>Observação</th></tr></thead><tbody>{filteredHistory.map((item, index) => <tr key={`${item.createdAt}-${index}`}><td>{stamp(item.createdAt)}</td><td>{item.recipient}</td><td>{statusLabel(item.status)}</td><td>{item.error || "—"}</td></tr>)}</tbody></table></div></section>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Prospecção IA"||webmailOpen}><ProspectPanel key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId} companyName={queue.settings.companyName||""} onCampaigns={()=>{setWebmailOpen(false);setTab("Automações");}}/></div>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Automações"}><MessageFlowDrafts key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId} companyName={queue.settings.companyName}/></div>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Automações"}><BroadcastDraftPanel key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId}/></div>}
    {queue?.actor.admin && tab === "Automações" && settings && <section className={styles.panel} aria-label="Situação do atendimento automático"><span className={styles.badge}>MOTOR DE CONVERSA</span><h2><Bot size={19}/> Atendimento contextual</h2><p><strong>{queue.settings.botEnabled ? queue.settings.botTestPhone ? "Habilitado apenas para o número de teste" : "Habilitado para novas conversas de clientes" : "Assistente geral desativado"}</strong> • {(queue.settings.flows||[]).filter(flow=>flow.enabled).length} fluxos ativos na configuração salva.</p><p>Os fluxos complementam a interpretação de mensagens novas. Quando não houver uma regra, o assistente usa o contexto disponível para esclarecer a solicitação ou encaminhar à equipe. A configuração habilitada não confirma conexão nem entrega no WhatsApp.</p><button type="button" onClick={()=>setTab("Assistente local")}>Configurar assistente geral <ChevronRight size={15}/></button><button type="button" onClick={()=>setTab("Conexão")}>Ver conexão WhatsApp <Plug size={15}/></button></section>}
    {queue?.actor.admin && tab === "Automações" && settings && <ChatAutomationBuilder key={companyId} botEnabled={settings.botEnabled} testMode={Boolean(settings.botTestPhone)} flows={settings.flows||[]} onChange={flows=>setSettings({...settings,flows})} onSave={()=>void saveSettings()} saving={busy}/>}
    {queue?.actor.admin && tab === "Assistente local" && settings && <section className={styles.panel}><span className={styles.badge}>REGRAS E MODELOS DE RESPOSTA</span><h2>Assistente da empresa</h2><div className={styles.botSwitch}><span><b>Respostas automáticas para mensagens novas</b><small>{settings.botEnabled ? "Ativo" : "Desativado"}</small></span><button type="button" aria-pressed={settings.botEnabled} disabled={busy} onClick={() => void toggleBotEnabled()}>{settings.botEnabled ? "Desativar" : "Ativar"}</button></div><p>Responde a novas mensagens elegíveis usando o contexto da conversa, os fluxos e as informações configuradas da empresa. Não reenvia respostas ao histórico, não inventa preços, diagnósticos nem disponibilidade, e respeita o atendimento humano.</p><label>Nome da empresa nas respostas<input maxLength={100} value={settings.companyName} onChange={event => setSettings({ ...settings, companyName: event.target.value })}/></label><label>Saudação opcional<textarea maxLength={500} value={settings.greeting} onChange={event => setSettings({ ...settings, greeting: event.target.value })}/></label><CompanyAttendanceProfile key={companyId+":"+settings.revision} value={settings.profile} onChange={profile=>setSettings({...settings,profile})}/><label>Número de teste (opcional)<input type="tel" maxLength={40} value={settings.botTestPhone || ""} onChange={event => setSettings({ ...settings, botTestPhone: event.target.value })}/></label><p>Com um número de teste, somente ele recebe respostas automáticas. Salve deixando o campo vazio para liberar o atendimento aos clientes.</p><fieldset className={styles.replyEditor}><legend>Expediente da equipe (horário de Brasília)</legend><p>Configure os dias atendidos. Deixe fechados os dias sem expediente. O aviso não promete atendimento imediato.</p>{(["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]).map((day,index)=>{
      const row=settings.businessHours?.find(item=>item.day===index);
      return <div key={day} className={styles.replyEditorRow}><strong>{day}</strong>
        <label>Abertura<input aria-label={day+" abertura"} type="time" value={row?.opens||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:event.target.value,closes:row?.closes||""}]})}/></label>
        <label>Fechamento<input aria-label={day+" fechamento"} type="time" value={row?.closes||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:row?.opens||"",closes:event.target.value}]})}/></label>
        <button type="button" disabled={!row} onClick={()=>setSettings({...settings,businessHours:(settings.businessHours||[]).filter(item=>item.day!==index)})}>Marcar fechado</button>
      </div>;
    })}</fieldset><fieldset className={styles.replyEditor}><legend>Acompanhamento do piloto</legend><p>Envia no máximo um lembrete por pergunta pendente, apenas no número de teste, dentro do expediente e após entrega confirmada.</p><label><input type="checkbox" disabled={!settings.botTestPhone || !settings.businessHours?.length} checked={settings.followUp?.enabled||false} onChange={event=>setSettings({...settings,followUp:{enabled:event.target.checked,delayMinutes:settings.followUp?.delayMinutes??120,enabledAt:settings.followUp?.enabledAt||""}})}/>Permitir lembrete de conversa sem resposta no piloto</label><label>Prazo do lembrete em minutos<input type="number" min={15} max={1380} value={settings.followUp?.delayMinutes??120} onChange={event=>setSettings({...settings,followUp:{enabled:settings.followUp?.enabled||false,delayMinutes:Number(event.target.value),enabledAt:settings.followUp?.enabledAt||""}})}/></label></fieldset><p>Conecte o WhatsApp da empresa para receber e responder às novas mensagens. Ao assumir uma conversa, o colaborador pausa o assistente naquele atendimento.</p><fieldset className={styles.replyEditor}><legend>Respostas rápidas da empresa</legend><p>Os atalhos preenchem a resposta para revisão. Digite um atalho e pressione Tab, ou clique no botão abaixo da conversa.</p>{(settings.quickReplies ?? defaultChatQuickReplies).map((reply,index)=><div key={index} className={styles.replyEditorRow}><label>Atalho<input value={reply.shortcut} maxLength={25} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,shortcut:event.target.value}:item)})}/></label><label>Setor<select value={reply.sector} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,sector:event.target.value as typeof item.sector}:item)})}>{["Todos",...chatSectors].map(sector=><option key={sector}>{sector}</option>)}</select></label><label>Serviço<input value={reply.service ?? ""} maxLength={48} placeholder="Geral" onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,service:event.target.value}:item)})}/></label><label className={styles.replyText}>Texto<textarea value={reply.text} maxLength={1200} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,text:event.target.value}:item)})}/></label><button type="button" onClick={()=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).filter((_,position)=>position!==index)})}>Remover atalho</button></div>)}<button type="button" disabled={(settings.quickReplies ?? defaultChatQuickReplies).length>=30} onClick={()=>setSettings({...settings,quickReplies:[...(settings.quickReplies ?? defaultChatQuickReplies),{shortcut:`/nova${Date.now()}`,sector:"Todos",text:"Edite a resposta para sua empresa."}]})}>Adicionar resposta rápida</button></fieldset><button disabled={busy} onClick={() => void saveSettings()}>Salvar configuração da empresa</button></section>}
    {queue?.actor.admin && tab === "Conexão" && <section className={styles.panel}><GroupInbox key={"groups:"+companyId} companyId={companyId}/><WhatsAppWebConnection key={companyId} companyId={companyId}/><hr/><h2>Recebimento de mensagens</h2><p>Sincronize novas mensagens e confirmações de entrega com a central de atendimento desta empresa.</p><button disabled={busy} onClick={() => void configureInbound()}>Ativar recebimento de mensagens</button></section>}
    </div>
    {queue && <div className={styles.webmailPane}>
      <button type="button" className={styles.mailBack} hidden={!webmailOpen} onClick={()=>{setWebmailOpen(false);setInboxChannel("all");setMobilePane("fila");}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à fila</button>
      <Webmail admin={queue.actor.admin} companyName={queue.settings.companyName||"da empresa"} onInbox={updateInbox} onSelection={setMailSelection} onPalette={setMailPalette} request={mailRequest} key={companyId+":"+queue.actor.username} companyId={companyId} operator={queue.actor.username} canWrite={queue.actor.canWrite} expanded={webmailOpen} fullMailbox={fullMailbox} onMailboxView={setFullMailbox} onOpen={()=>openBox()}/>
    </div>}
    </div>
    <footer className={styles.footer}><span>ProAR • Central de relacionamento</span><span><ShieldCheck size={12}/> Informações protegidas por empresa e perfil de acesso</span></footer>
    </div>
  </main>;
}
