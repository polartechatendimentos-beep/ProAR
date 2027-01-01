"use client";
import {ConversationQuoteAction} from "./ConversationQuoteAction";
import { SessionLockButton } from "@/components/SessionLockButton";
import {displayChatContactName} from "@/lib/chatdesk-directory-name";

import {inferFeedbackTone} from "@/lib/ui-feedback";
import {messageVisualKind,messageVisualLabel} from "@/lib/chatdesk-message-visual";
import { Mail, Plus, PanelRight, Clock3, UsersRound, CalendarDays, ListFilter, Zap, Tag, History, MousePointer2, ArrowRightLeft, Flag, Check } from "lucide-react";
import {resolveWhatsAppDefault} from "@/lib/whatsapp-default-inbox";
import type {ExtraDraftStore} from "@/lib/chatdesk-extra-drafts";
import {useWhatsAppQueueIndicators} from "./useWhatsAppQueueIndicators";
import {confirmedInboxAccounts,secondaryInboxAccounts} from "@/lib/whatsapp-inbox-navigation";
import {useWhatsAppAccounts,formatWhatsAppNumber} from "./useWhatsAppAccounts";
import {LegacyGroupAudit} from "./LegacyGroupAudit";
import {hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
import { AdditionalWhatsAppInbox } from "./AdditionalWhatsAppInbox";
import {inboxReceptionSignal} from "@/lib/chatdesk-reception-health";
import {IntegrationReceptionMonitor} from "./IntegrationReceptionMonitor";
import {defaultAutonomousConfig} from "@/lib/proar-autonomous-config";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import { AutonomousMonitor } from "./AutonomousMonitor";
import { AutonomousServicePicker } from "./AutonomousServicePicker";
import { IAChannelReadiness } from "./IAChannelReadiness";
import { TechnicalRelaySimulator } from "./TechnicalRelaySimulator";
import { AttendanceCopilot } from "./AttendanceCopilot";
import { ReceptionDiagnosis } from "./ReceptionDiagnosis";
import { InboxAlerts } from "./InboxAlerts";
import {TeamPresence} from "./TeamPresence";
import { Webmail, type MailRequest, type MailSelection } from "./Webmail";
import { WhatsAppMessageActions } from "./WhatsAppMessageActions";
import { WhatsAppHistory } from "./WhatsAppHistory";
import { WhatsAppAttachment } from "./WhatsAppAttachment";
import { WhatsAppShareDraft } from "./WhatsAppShareDraft";
import { MediaUpload } from "./MediaUpload";
import { GroupInbox } from "./GroupInbox";
import { ProarModuleTitle } from "@/components/ProarModuleTitle";
import type {CrmChannelTarget} from "./AdditionalCrmReview";
import { ChatCrmPipeline } from "./ChatCrmPipeline";
import { ChatCrmConversationStages } from "./ChatCrmConversationStages";
import { TimelineEmailCompose } from "./TimelineEmailCompose";
import { mixedTimeline, timelineMailKey } from "@/lib/chatdesk-timeline";
import { ProspectCrmOverview } from "./ProspectCrmOverview";
import type {VisitDraft} from "./ProspectVisitReview";
import { CompanyAttendanceProfile } from "./CompanyAttendanceProfile";
import { ConversationLearning } from "./ConversationLearning";
import { AttendanceSupervision } from "./AttendanceSupervision";
import { InboundCustomerBadge } from "./InboundCustomerBadge";
import {defaultChatCompanyProfile} from "@/lib/chatdesk-company-profile";
import {ChatReplyAssistant} from "@/components/ChatReplyAssistant";
import { useCallback, useEffect, useMemo, useRef, useState, Fragment, type FormEvent } from "react";
import Link from "next/link";
import { matchesWorkFilter, overdueReturn, workFilters, type WorkFilter } from "../../lib/chatdesk-work-filter";
import { chatServiceLevel, defaultServiceLevel, planQueueDistribution, serviceLevelLabel, serviceLevelDetail,serviceLevelWallLabel, validateServiceLevel, type ServiceLevelSettings } from "../../lib/chatdesk-service-level";
import { messageMatches, messagePreview, matchesMessageFilters } from "../../lib/chatdesk-text-search";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, MessageSquare, LayoutGrid, Bell, Bot, Plug, RefreshCw, Inbox, Search, Headphones, Building2, UserRound, ShieldCheck, Send, StickyNote, ChevronRight, Maximize2, Minimize2, Moon, Sun, Workflow, Settings2, CheckCheck, Menu, EllipsisVertical, UserRoundCheck } from "lucide-react";
import { ChatdeskCustomerContext, type ChatdeskContextOrder } from "../../components/ChatdeskCustomerContext";
import { ChatdeskSystemActions } from "../../components/ChatdeskSystemActions";
import { WhatsAppWebConnection } from "../../components/WhatsAppWebConnection";
import { ChatAutomationBuilder } from "../../components/ChatAutomationBuilder";
import { fillQuickReply, quickReplyVariables, unfilledQuickReplyFields } from "../../lib/chatdesk-quick-reply-vars";
import {isChatAttended} from "@/lib/chatdesk-next-action";
import { chatUnread,comparePinnedChats,chatSectors, visibleChatSectors, chatStages, reviewChatRouting, localOrderDraft, chatQueuePriority, sortChatQueue, defaultChatQuickReplies, canMarkChatAnswered, type ChatActor, type ChatConversation, type LocalChatSettings } from "../../lib/chatdesk-local";
import {latestChatEvidence} from "../../lib/chatdesk-message-evidence";
import {chatdeskSummary,humanWaitingChats} from "../../lib/chatdesk-summary";
import {chatWaitingLabel, unansweredChats, latestChatInbound, isClosingThanks} from "../../lib/chatdesk-next-action";
import { attendanceAvatar, attendanceTone } from "./attendance-visual";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";
import {BrazilianScheduleInput} from "@/components/BrazilianScheduleInput";
import {eligibleChatQueue} from "../../lib/chatdesk-eligible-queue";
import { BroadcastDraftPanel } from "./BroadcastDraftPanel";
import { ProspectPanel } from "./ProspectPanel";
import {chatMessageStatus} from "@/lib/chatdesk-message-status";
import {MessageDeliveryIndicator} from "./MessageDeliveryIndicator";
import {InboxQueueTitle,InboxQueueSearch,InboxQuickFilters,InboxAttendedFilter,InboxQueueSettings,InboxLoadedSummary,InboxRowComplete,InboxOperationalBadge} from "./ChannelInboxControls";
import {chatOperationalStep,operationalStepCounts,type OperationalStepFilter} from "../../lib/chatdesk-operational-next-step";
import {followUpDueAt,mayCreateFollowUp} from "../../lib/chatdesk-followup-operational";
import { CustomerReturnPortfolio } from "./CustomerReturnPortfolio";
import { Radar } from "lucide-react";
import { MessageFlowDrafts } from "./MessageFlowDrafts";
import { inboxItems, type InboxChannel, type MailInbox, type MailPreview } from "@/lib/chatdesk-inbox";
import type {MailPalette} from "@/lib/webmail-palette";
import { useAttendancePalette } from "./useAttendancePalette";

const noTimelineMail:MailPreview[]=[];
type HistoryItem = { status: string; recipient: string; createdAt: string; error?: string };
type Queue = { companyId: string; actor: ChatActor; items: ChatConversation[]; hasMore: boolean; nextOffset: number; settings: LocalChatSettings; history: HistoryItem[] };
function scrollToMessageInHistory(key:string){
  const target=document.getElementById("proar-chat-msg-"+key);
  const history=target?.closest<HTMLElement>('[aria-label="Histórico da conversa"]');
  if(!target||!history)return;
  const item=target.getBoundingClientRect(),viewport=history.getBoundingClientRect();
  if(item.top<viewport.top)history.scrollTop+=item.top-viewport.top;
  else if(item.bottom>viewport.bottom)history.scrollTop+=item.bottom-viewport.bottom;
}
const tabs = ["Atendimentos", "Outros WhatsApps", "Grupos", "CRM", "Prospecção IA", "Automações", "Lembretes", "Assistente local", "Ações no sistema", "Conexão"] as const;
const mainTabs = ["Atendimentos", "Outros WhatsApps", "CRM", "Ações no sistema"] as const;
const adminTabs = ["Prospecção IA", "Automações", "Lembretes", "Assistente local", "Conexão"] as const;
const railBrand: Partial<Record<typeof tabs[number], string>> = { Atendimentos: "azul-turquesa", "Outros WhatsApps": "esmeralda", CRM: "ambar", "Ações no sistema": "violeta" };
const adminBrand: Partial<Record<typeof tabs[number], string>> = { "Prospecção IA": "azul-indigo", Lembretes: "ambar", "Assistente local": "turquesa-claro", Conexão: "verde-agua" };
const automationViews = ["Fluxos de conversa", "Rascunhos de mensagens", "Transmissões", "Monitor de execução"] as const;
const assistantViews = ["Monitoramento", "Regras e respostas", "Serviços autorizados", "Equipe e horários", "Testes e piloto", "Aprendizado"] as const;
const tabIcons = { Grupos: UsersRound, Atendimentos: MessageSquare, "Outros WhatsApps": MessageSquare, CRM: LayoutGrid, "Prospecção IA": Radar, Automações: Workflow, Lembretes: Bell, "Assistente local": Bot, "Ações no sistema": Bot, Conexão: Plug };
const inboxClock=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"});
const inboxDay=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit"});
function inboxStamp(value:string) {
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return "";
 return inboxDay.format(date)===inboxDay.format(new Date())&&Math.abs(Date.now()-date.getTime())<86400000?inboxClock.format(date):inboxDay.format(date);
}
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
const statusLabel=(value?:string)=>chatMessageStatus(value)?.label||"";
export default function Atendimento() {
  const [tab, setTab] = useState<typeof tabs[number]>("Atendimentos");
  const [physicalInbox,setPhysicalInbox]=useState(false);
  const [crmChannelTarget,setCrmChannelTarget]=useState<CrmChannelTarget|null>(null);
  const [directChannel,setDirectChannel]=useState<"2"|"3"|"4"|null>(null);
  const [groupChannel,setGroupChannel]=useState<"principal"|"2"|"3"|"4">("principal");
  const [visitDraft,setVisitDraft]=useState<{companyId:string;actor:string;draft:VisitDraft}|null>(null);
  const [webmailOpen, setWebmailOpen] = useState(false);
  const [mailSelection,setMailSelection]=useState<MailSelection|null>(null);
  const [mailPalette,setMailPalette]=useState<MailPalette>({});
  const [fullMailbox,setFullMailbox]=useState(false);
  const [inboxChannel,setInboxChannel]=useState<InboxChannel>("whatsapp");
  const [mailInbox,setMailInbox]=useState<MailInbox>({items:[],connected:0,unavailable:0,state:"loading"});
  const [mailRequest,setMailRequest]=useState<MailRequest|null>(null);
  const [showNew,setShowNew]=useState(false);
  const [automationView,setAutomationView]=useState<typeof automationViews[number]>("Fluxos de conversa");
  const [assistantView,setAssistantView]=useState<typeof assistantViews[number]>("Monitoramento");
  const mailRequestSequence=useRef(0);
  const updateInbox=useCallback((snapshot:MailInbox)=>setMailInbox(snapshot),[]);
  const openMail=(item:MailPreview)=>{setMailRequest({item,requestId:++mailRequestSequence.current});setFullMailbox(false);setTab("Atendimentos");setWebmailOpen(true);};
  const openBox=(full=false)=>{setMailRequest(null);setFullMailbox(full);setTab("Atendimentos");setInboxChannel("email");setWebmailOpen(true);};

  const { darkMode, toggleTheme } = useAttendancePalette();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [selected, setSelected] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [detailView,setDetailView]=useState<"Detalhes"|"Histórico"|"Anotações">("Detalhes");
  const [contextTab,setContextTab]=useState<"Cliente"|"OS e agenda"|"Assistente"|"Tarefa">("Cliente");
  const [mobilePane,setMobilePane]=useState<"fila"|"conversa"|"ficha">("fila");
  const [mobileMenu,setMobileMenu]=useState(false),[mobileTools,setMobileTools]=useState(false);
  const [rowCompleting,setRowCompleting]=useState("");const rowCompletion=useRef(false);
  const [chat, setChat] = useState<ChatConversation | null>(null);
  const [linkedOrder,setLinkedOrder]=useState<{phone:string;order:ChatdeskContextOrder}|null>(null);
  const [timelineMail,setTimelineMail]=useState<{scope:string;items:MailPreview[];status:string}>({scope:"",items:[],status:""});
  const [emailPanel,setEmailPanel]=useState<{scope:string;open:boolean;messageKey?:string}>({scope:"",open:false});
  const [search, setSearch] = useState("");
  const [recentFirst,setRecentFirst]=useState(false);
  const [threadQuery, setThreadQuery] = useState("");
  const [replyQuote,setReplyQuote]=useState<{phone:string;id:string;direction:"in"|"out";text:string}|null>(null);
  const [targetKey, setTargetKey] = useState("");
  const [linkedMessage,setLinkedMessage] = useState("");
  const [linkStatus,setLinkStatus] = useState("");
  const linkedMessageFound = Boolean(linkedMessage && chat?.messages.some(item => item.direction+"-"+item.id === linkedMessage));
  const [queueFilters,setQueueFilters] = useState({from:"",to:"",media:""});
  const queueFilterActive = Boolean(queueFilters.from || queueFilters.to || queueFilters.media);
  const invalidQueueDates = Boolean(queueFilters.from && queueFilters.to && queueFilters.from > queueFilters.to);
  const [messageFilters,setMessageFilters] = useState({from:"",to:"",media:""});
  const invalidDates = Boolean(messageFilters.from && messageFilters.to && messageFilters.from > messageFilters.to);
  const searchingThread = Boolean(threadQuery.trim() || messageFilters.from || messageFilters.to || messageFilters.media);
  const threadHits = useMemo(() => {
    const hits = new Map<string, [number, number][]>();
    if (searchingThread && !invalidDates) for (const item of chat?.messages || []) {
      if (!matchesMessageFilters(item,messageFilters)) continue;
      const ranges = messageMatches(item.text || "", threadQuery);
      if (ranges.length || !threadQuery.trim()) hits.set(item.direction + "-" + item.id, ranges);
    }
    return hits;
  }, [chat?.messages, threadQuery, messageFilters, searchingThread, invalidDates]);
  const hitKeys = Array.from(threadHits.keys());
  const activeKey = threadHits.has(targetKey) ? targetKey : hitKeys[0];
  const hitIndex = hitKeys.indexOf(activeKey);
  const scrollMessageKey = linkedMessageFound ? linkedMessage : activeKey;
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
    if (scrollMessageKey) scrollToMessageInHistory(scrollMessageKey);
  }, [scrollMessageKey, threadQuery, selected, mobilePane, tab]);
  const [newPhone, setNewPhone] = useState("");
  const [startBusy, setStartBusy] = useState(false);
  const [startNotice, setStartNotice] = useState("");
  const [workFilter,setWorkFilter] = useState<WorkFilter>("all");
  const [operationalStep,setOperationalStep]=useState<OperationalStepFilter>("all");
  const [sector, setSector] = useState("Todos");
  const [mine, setMine] = useState(false);
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [supervisorOnly,setSupervisorOnly]=useState(false);
  const [responseTime,setResponseTime]=useState(15);
  const [distributionBusy,setDistributionBusy]=useState(false);
  // Texto da lista de atendentes enquanto a pessoa digita; salvo junto com as configurações sem depender de sair do campo.
  const [agentsDraft,setAgentsDraft]=useState<string|null>(null);
  const [queueClock, setQueueClock] = useState(0);
  const [focused, setFocused] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [extraDrafts,setExtraDrafts]=useState<ExtraDraftStore>({});
  const [quickReplyQuery, setQuickReplyQuery] = useState("");
  function updateDraft(phone: string, internal: boolean, update: string | ((previous: string) => string)) {
    if (!phone) return;
    const key = phone + (internal ? ":note" : ":reply");
    setDrafts(previous => {
      const before = previous[key] ?? "";
      const after = (typeof update === "function" ? update(before) : update).slice(0, 3000);
      if (before === after) return previous;
      const next = {...previous};
      if (after) next[key] = after;
      else delete next[key];
      return next;
    });
  }
  const [followUpDue,setFollowUpDue]=useState("");
  const [followUpNote,setFollowUpNote]=useState("");
  const [note, setNote] = useState(false);
  const text = drafts[selected + (note ? ":note" : ":reply")] ?? "";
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
  const chatRequest = useRef(0);
  const queueInFlight = useRef(0);
  const chatInFlight = useRef(0);
  const selection = useRef("");
  const queueSearch = useRef<HTMLInputElement>(null);
  const queuePanel = useRef<HTMLDivElement>(null);
  const queuePosition = useRef({panel:0, viewport:0});
  const queueFocusRequested = useRef(false);
  function preserveQueuePosition() {
    if (!queuePanel.current) return;
    queuePosition.current = {panel:queuePanel.current.scrollTop, viewport:window.scrollY};
  }
  function showOverviewQueue(filter: "all" | "waiting" | "sla" | "unassigned") {
    setWebmailOpen(false); setInboxChannel(filter==="all"?"all":"whatsapp");
    setSearch(""); setQueueFilters({from:"",to:"",media:""});
    setSector("Todos"); setWorkFilter(filter==="sla"?"sla":filter==="unassigned"?"unassigned":"all"); setMine(false);
    setWaitingOnly(filter==="waiting"); setSupervisorOnly(false);
    focusQueueSearch();
  }
  function focusQueueSearch() {
    queueFocusRequested.current = true;
    setMobilePane("fila");
    if (queueSearch.current?.getClientRects().length) {
      queueSearch.current.focus({preventScroll:true});
      queueFocusRequested.current = false;
    }
  }
  useEffect(() => {
    if (tab !== "Atendimentos" || mobilePane !== "fila") return;
    const frame = window.requestAnimationFrame(() => {
      const panel = queuePanel.current;
      if (!panel) return;
      panel.scrollTop = queuePosition.current.panel;

      if (queueFocusRequested.current) {
        queueSearch.current?.focus({preventScroll:true});
        queueFocusRequested.current = false;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab,mobilePane,webmailOpen]);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const companyId = queue?.companyId || "";
  const {accounts:whatsappAccounts,defaultAccountNumber,available:accountsAvailable,refresh:refreshWhatsAppAccounts}=useWhatsAppAccounts(companyId);
  const resolvedDefault=resolveWhatsAppDefault(defaultAccountNumber,whatsappAccounts);
  const preferredExtra=resolvedDefault.kind==="additional"?resolvedDefault.channel:undefined;
  const showPreferred=tab==="Atendimentos"&&!webmailOpen&&!physicalInbox&&Boolean(preferredExtra);
  const preferredUnavailable=tab==="Atendimentos"&&!webmailOpen&&!physicalInbox&&resolvedDefault.kind==="unavailable";
  const principalAccount=whatsappAccounts.find(account=>account.channel==="principal");
  const principalNumber=principalAccount?.accountNumber;
  const principalLabel=principalAccount?.label;
  const confirmedAccounts=confirmedInboxAccounts(whatsappAccounts);
  const secondaryAccounts=secondaryInboxAccounts(confirmedAccounts,defaultAccountNumber,resolvedDefault.kind);
  const extraIndicators=useWhatsAppQueueIndicators(companyId,confirmedAccounts);
  const primaryCount=queue?.items.filter(item=>item.channelId===undefined&&chatUnread(item)).length||0;
  const unreadMail=mailInbox.items.filter(item=>item.unread).length;
  const defaultChannel=resolvedDefault.kind==="additional"?resolvedDefault.channel:resolvedDefault.kind==="principal"?"principal":undefined;
  const badgeFor=(channel:string|undefined)=>{const indicator=channel==="principal"&&queue?{count:primaryCount,partial:queue.hasMore}:channel?extraIndicators[channel]:undefined;return indicator&&indicator.count>0?<span className={styles.inboxRailBadge} title={`${indicator.count} não lidas nos registros carregados${indicator.partial?" (parcial)":""}`}>{indicator.count>99?"99+":indicator.count}{indicator.partial&&indicator.count<=99?"+":""}</span>:null;};
  const directAccount=confirmedAccounts.find(account=>account.channel===directChannel);
  const activeAccount=showPreferred?confirmedAccounts.find(account=>account.channel===preferredExtra):tab==="Outros WhatsApps"?directAccount:tab==="Atendimentos"?principalAccount:undefined;
  const accountTitle=activeAccount?.label|| (activeAccount?.accountNumber?formatWhatsAppNumber(activeAccount.accountNumber):"WhatsApp");
  const groupAccount=confirmedAccounts.find(account=>account.channel===groupChannel);
  const timelinePhone=chat?.phone||"";
  const timelineEventId=chat?.messages.findLast(m=>m.direction==="in")?.id||"";
  const timelineScope=JSON.stringify([companyId,queue?.actor.username||"",timelinePhone,principalNumber,timelineEventId,chat?.messages.findLast(m=>m.direction==="in")?.origin?.instance]);
  const authorizedMail=timelineMail.scope===timelineScope?timelineMail.items:noTimelineMail;
  const mailFreshness=JSON.stringify([mailInbox.connected,mailInbox.markers||[]]);
  const timeline=useMemo(()=>mixedTimeline(chat?.messages||[],searchingThread?noTimelineMail:authorizedMail),[chat,searchingThread,authorizedMail]);
  const emailPanelOpen=emailPanel.scope===timelineScope&&emailPanel.open;
  const selectedMail=authorizedMail.find(item=>item.folder!=="sent"&&timelineMailKey(item)===emailPanel.messageKey)||authorizedMail.find(item=>item.folder!=="sent")||null;
  useEffect(()=>{
    if(!companyId||!timelinePhone||!principalNumber||!timelineEventId)return;
    const controller=new AbortController();
    fetch("/api/atendimento/webmail?"+new URLSearchParams({timelinePhone,timelineChannel:"principal",timelineAccountNumber:principalNumber,timelineEventId}),{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}})
      .then(async response=>{const result=await response.json();if(!response.ok||!Array.isArray(result.items))throw Error();return result;})
      .then(result=>{if(!controller.signal.aborted)setTimelineMail({scope:timelineScope,items:result.items,status:result.status});})
      .catch(()=>{if(!controller.signal.aborted)setTimelineMail({scope:timelineScope,items:[],status:"unavailable"});});
    return ()=>controller.abort();
  },[companyId,timelinePhone,timelineScope,mailFreshness,principalNumber,timelineEventId]);
  const requestHeaders = useCallback((): Record<string, string> => companyId ? { "X-Proar-Company-ID": companyId } : {}, [companyId]);
  const resetQueueView = useCallback(() => {
    viewGeneration.current++;
    queuePosition.current = {panel:0, viewport:0};
    queueFocusRequested.current = false;
    selection.current=""; pending.current=null;
    setLinkedMessage(""); setLinkStatus("");
    setSelected(""); setChat(null); setQueue(null); setSettings(null);
    setDrafts({}); setExtraDrafts({}); setQuickReplyQuery(""); setFeedback(""); setStartNotice(""); setNewPhone(""); setSearch("");
    dismissRun.current=null; setDismissBusy(false); setBusy(false); setStartBusy(false); setNote(false); setConsentReason(""); setOrderId(""); setMediaSelection(null); setMediaResult(null);
    setHistoryFilter(""); setHistoryDate(""); setMine(false); setWaitingOnly(false); setSupervisorOnly(false);
    setVisitDraft(null);setCrmChannelTarget(null);setWebmailOpen(false);setInboxChannel("whatsapp");setMailRequest(null);setMailSelection(null);setMailPalette({});setShowNew(false);setMailInbox({items:[],connected:0,unavailable:0,state:"loading"});setSector("Todos");setWorkFilter("all");setQueueFilters({from:"",to:"",media:""}); setTab("Atendimentos"); setPhysicalInbox(false); setDirectChannel(null); setGroupChannel("principal"); setMobilePane("fila"); setFocused(false); setAssistantOpen(false);
  },[]);
  const loadQueue = useCallback(async (offset = 0) => {
    const run=++queueRequest.current;
    queueInFlight.current++;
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
      const nextScope=JSON.stringify([data.companyId,data.actor.username,data.actor.admin]);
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
        return {...data,items:offset ? [...new Map([...previous.items,...fresh].map(item=>[item.phone,item])).values()] : fresh};
      });
      setSettings(previous => previous || data.settings);
      setQueueClock(Date.now());
      setLoadError("");
    } catch (error) {
      if (run===queueRequest.current) setLoadError(error instanceof Error ? error.message : "Falha ao carregar.");
    } finally {
      queueInFlight.current--;
      if (run===queueRequest.current) setLoading(false);
    }
  }, [requestHeaders,resetQueueView,setSettings]);
  const loadChat = useCallback(async (phone: string) => {
    if (!phone) return;
    const scope=viewGeneration.current;
    const run=++chatRequest.current;
    chatInFlight.current++;
    try {
      const response = await fetch(`/api/atendimento?phone=${encodeURIComponent(phone)}`, { cache: "no-store", headers: requestHeaders() });
      if ([401,403,404].includes(response.status)) {
        if (run===chatRequest.current && scope===viewGeneration.current && selection.current === phone) {
          setChat(null);
          setFeedback("Atendimento indisponível ou acesso encerrado.");
        }
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Atendimento indisponível.");
      if (run===chatRequest.current && scope===viewGeneration.current && selection.current === phone) setChat(previous => previous?.phone === phone && previous.revision > data.chat.revision ? previous : data.chat);
    } catch (error) { if (run===chatRequest.current && scope===viewGeneration.current && selection.current === phone) { setFeedback(error instanceof Error ? error.message : "Falha ao carregar. Tente novamente."); } }
    finally { chatInFlight.current--; }
  }, [requestHeaders]);
  // Initial synchronization with server data; state updates follow the HTTP response.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if(!signedOut&&!accessDenied) void loadQueue(); }, [loadQueue,signedOut,accessDenied]);
  function selectConversation(phone: string, query = "", messageKey = "", filters = {from:"",to:"",media:""}) { setPhysicalInbox(true); setReplyQuote(null); setDetailView("Detalhes"); setContextTab("Cliente"); preserveQueuePosition(); setLinkedMessage(""); setLinkStatus(""); setMessageFilters(filters); setThreadQuery(query); setTargetKey(messageKey); selection.current = phone; setSelected(phone); setMobilePane(phone?"conversa":"fila"); setFeedback(""); setOrderId(""); setNote(false); setChat(null); setQuickReplyQuery(""); setConsentReason(""); pending.current = null; if (phone) void loadChat(phone); }
  useEffect(()=>{
    if(!companyId)return;
    const channel=new URLSearchParams(window.location.search).get("canal");
    if(channel==="email"){setInboxChannel("email");setTab("Atendimentos");setFullMailbox(true);setWebmailOpen(true);}
    else if(channel==="whatsapp"){setInboxChannel("whatsapp");setTab("Atendimentos");setWebmailOpen(false);if(new URLSearchParams(window.location.search).get("fila")==="aguardando")setWaitingOnly(true);}
  },[companyId]);
  useEffect(()=>{
    if(!companyId)return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const phone = params.get("contato");
    if (!phone || !/^55[1-9]\d{9,10}$/.test(phone)) return;
    const messageKey = params.get("mensagem") || "";
    setLinkedMessage(messageKey.length <= 512 && /^(in|out|note|event)-[\s\S]+$/.test(messageKey) ? messageKey : "");
    setTab("Atendimentos");setInboxChannel("whatsapp");setWebmailOpen(false);setPhysicalInbox(true);setCrmChannelTarget(null);setDirectChannel(null);
    selection.current=phone;
    setSelected(phone);
    setMobilePane("conversa");
    void loadChat(phone);
  },[loadChat,companyId]);
  // Notification links contain only an opaque destination. Resolve it in the
  // authenticated tenant and also handle clicks when this tab is already open.
  const notificationActor=queue?.actor.username;
  useEffect(()=>{
    if(!companyId||!notificationActor)return;
    let active:AbortController|null=null;
    const navigate=async()=>{
      const params=new URLSearchParams(window.location.hash.slice(1));
      const channel=params.get("notificacao");
      if(channel!=="email"&&channel!=="whatsapp")return;
      active?.abort();
      const controller=new AbortController();active=controller;
      const generation=viewGeneration.current,hash=window.location.hash;
      const current=()=>!controller.signal.aborted&&generation===viewGeneration.current&&window.location.hash===hash;
      await Promise.resolve();
      if(!current())return;
      setTab("Atendimentos");setInboxChannel(channel);setMailRequest(null);
      setWebmailOpen(channel==="email");setFullMailbox(channel==="email");setMobilePane("fila");
      selection.current="";setSelected("");setChat(null);pending.current=null;
      setLinkedMessage("");setLinkStatus("");setFeedback("");setSearch("");setMine(false);setSector("Todos");setWaitingOnly(false);setSupervisorOnly(false);setWorkFilter("all");setQueueFilters({from:"",to:"",media:""});setMessageFilters({from:"",to:"",media:""});setThreadQuery("");setTargetKey("");
      if(channel==="whatsapp"){
        const target=params.get("destino");
        if(target&&/^[a-f0-9]{64}$/.test(target)){
          try{
            const response=await fetch("/api/atendimento/webmail/push/target?target="+encodeURIComponent(target),{headers:requestHeaders(),cache:"no-store",signal:controller.signal});
            const result=await response.json();
            if(!current())return;
            if(response.ok&&typeof result.phone==="string"&&/^[1-9]\d{9,14}$/.test(result.phone)){
              selection.current=result.phone;setSelected(result.phone);setMobilePane("conversa");setDetailView("Detalhes");setContextTab("Cliente");setOrderId("");setNote(false);setQuickReplyQuery("");setConsentReason("");
              void loadChat(result.phone);
            }else setFeedback("Conversa da notificação não localizada. Consulte as entradas recentes do WhatsApp.");
          }catch{if(current())setFeedback("Não foi possível abrir a conversa da notificação. Consulte a fila.");}
        }
      }
      if(current())window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
    };
    const listener=()=>{void navigate();};
    listener();window.addEventListener("hashchange",listener);
    return()=>{active?.abort();window.removeEventListener("hashchange",listener);};
  },[companyId,notificationActor,requestHeaders,loadChat]);
  useEffect(() => {
    if(signedOut || accessDenied) return;
    const refreshVisible=()=>{if(document.visibilityState==="visible"){if(!queueInFlight.current)void loadQueue();if(selected&&!chatInFlight.current)void loadChat(selected);}};
    const timer=window.setInterval(refreshVisible,15000);
    document.addEventListener("visibilitychange",refreshVisible);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refreshVisible);};
  }, [loadQueue, loadChat, selected, signedOut, accessDenied]);
  const serviceLevelSettings = useMemo<ServiceLevelSettings>(()=>{try{return validateServiceLevel(queue?.settings.serviceLevel);}catch{return defaultServiceLevel;}},[queue?.settings.serviceLevel]);
  const serviceLevelDraft=settings?.serviceLevel??serviceLevelSettings;
  const searchMatches = useMemo(() => {
    const term = normalizeSearch(search);
    const phoneTerm = /^[+\d\s().-]+$/.test(search) ? search.replace(/\D/g, "") : "";
    const hits = new Map<string, ChatConversation["messages"][number]>();
    const items = invalidQueueDates ? [] : (queue?.items || []).filter(item => {
      if ((mine && item.assignee !== queue?.actor.username) || (sector !== "Todos" && item.sector !== sector)) return false;
      if(operationalStep!=="all"&&chatOperationalStep(item,queueClock)!==operationalStep)return false;
      if (!matchesWorkFilter(item, workFilter, queueClock, workFilter === "delivery" && Boolean(chatQueuePriority(item,queueClock).deliveryIssue), workFilter==="sla"&&chatServiceLevel(item,queueClock,serviceLevelSettings,queue?.settings.businessHours).state==="estourado",chatUnread(item))) return false;
      if (!term && !queueFilterActive) return true;
      const identity = normalizeSearch(`${displayChatContactName(item)} ${item.name} ${item.phone} ${item.orderId || ""}`);
      const identityMatch = Boolean(term && (identity.includes(term) || (phoneTerm.length >= 3 && item.phone.replace(/\D/g, "").includes(phoneTerm))));
      const eligible = (message: ChatConversation["messages"][number]) => matchesMessageFilters(message,queueFilters);
      const match = item.messages.findLast(message => eligible(message) && normalizeSearch([message.text,message.mediaFileName,message.mediaKind].filter(Boolean).join(" ")).includes(term))
        || (queueFilterActive && identityMatch ? item.messages.findLast(eligible) : undefined);
      if (match) hits.set(item.phone,match);
      return Boolean(match) || (!queueFilterActive && identityMatch);
    });
    return {items,hits,term};
  },[queue,mine,sector,search,workFilter,queueClock,queueFilters,queueFilterActive,invalidQueueDates,serviceLevelSettings,operationalStep]);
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
  function openQueueResult(item: ChatConversation) {
    const match = searchMatches.hits.get(item.phone);
    const query = match && normalizeSearch(match.text || "").includes(searchMatches.term) ? search : "";
    selectConversation(item.phone,query,match ? match.direction+"-"+match.id : "",queueFilters);
  }
  const supervisorWaiting=useMemo(()=>queue?.actor.admin?unansweredChats(matching,queueClock):[],[queue?.actor.admin,matching,queueClock]);
  const supervisorOverdue=supervisorWaiting.filter(entry=>entry.elapsedMinutes>=responseTime);
  const supervisorAges=new Map(supervisorOverdue.map(entry=>[entry.chat.phone,entry.elapsedMinutes]));
  const filtered = supervisorOnly&&queue?.actor.admin ? supervisorOverdue.map(entry=>entry.chat) : waitingOnly ? humanWaitingChats(matching,queueClock).map(entry=>entry.chat) : recentFirst ? [...matching].sort((a,b)=>(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)) : sortChatQueue(matching,queueClock);
  const advancedQueueFilters=supervisorOnly||sector!=="Todos"||workFilter!=="all"||queueFilterActive||operationalStep!=="all";
  const onlyWhatsAppFilters=mine||waitingOnly||advancedQueueFilters;
  function clearAdvancedQueueFilters() {
    setSupervisorOnly(false);setSector("Todos");setWorkFilter("all");setOperationalStep("all");setQueueFilters({from:"",to:"",media:""});
  }
  function chooseQuickQueue(mode:"all"|"mine"|"waiting"|"unread"|"pinned"|"attended") {
    clearAdvancedQueueFilters();setMine(mode==="mine");setWaitingOnly(mode==="waiting");
    if(mode==="unread"||mode==="pinned"||mode==="attended")setWorkFilter(mode);
    if(mode!=="all")setInboxChannel("whatsapp");
  }
  const pinnedFiltered=supervisorOnly||waitingOnly?filtered:[...filtered].sort(comparePinnedChats);
  const unifiedRows=inboxItems(pinnedFiltered,mailInbox.items,{channel:inboxChannel,search,whatsappFilters:onlyWhatsAppFilters,prioritized:item=>Boolean(item.pinnedAt)||!recentFirst&&chatQueuePriority(item,queueClock).band<3});
  const channelCounts={whatsapp:queue?.items.length||0,email:mailInbox.items.length,all:(queue?.items.length||0)+mailInbox.items.length};
  const queueSummary=chatdeskSummary(queue?.items||[],queueClock);
  const activeQueueItems=(queue?.items||[]).filter(item=>!isChatAttended(item));
  const attendedQueueCount=(queue?.items||[]).filter(isChatAttended).length;
  const receptionSignal=useMemo(()=>queue?.actor.admin?inboxReceptionSignal(queue.items,queueClock,queue.hasMore,Boolean(loadError)):null,[queue,queueClock,loadError]);
  const unassignedWaiting=queue?humanWaitingChats(queue.items,queueClock).filter(({chat})=>!chat.assignee?.trim()).length:0;
  const loadedLevels=queue?.actor.admin?queue.items.map(item=>chatServiceLevel(item,queueClock,serviceLevelSettings,queue.settings.businessHours)):[];
  const loadedSlaBreaches=loadedLevels.filter(level=>level.state==="estourado").length;
  const unknownSla=loadedLevels.filter(level=>level.state==="não calculado").length;
  const loadedThirtyMinutes=loadedLevels.filter(level=>level.elapsedMinutes!==null&&level.elapsedMinutes>30&&level.state!=="sem pendência").length;
  const feedbackTone=inferFeedbackTone(feedback);
  const nextChat=humanWaitingChats(filtered,queueClock)[0]||null;
  const eligibleQueue=queue?eligibleChatQueue(queue.items,queue.actor,queue.companyId,queueClock,selected):[];
  const nextEligible=eligibleQueue[0];
  const filteredHistory = (queue?.history || []).filter(item => (!historyFilter.trim() || item.recipient.toLowerCase().includes(historyFilter.trim().toLowerCase())) && (!historyDate || new Date(item.createdAt).toISOString().slice(0, 10) === historyDate));
  const routingReview = chat ? reviewChatRouting(chat) : null;
  const quickReplies = (queue?.settings.quickReplies ?? defaultChatQuickReplies).filter(reply=>reply.sector==="Todos" || reply.sector===chat?.sector);
  const quickReplyContext = { name: chat?.name, companyName: settings?.companyName || queue?.settings.companyName, orderId: chat?.orderId, agentName: queue?.actor.displayName };
  const unfilledFields = unfilledQuickReplyFields(text);
  const quickReplyTerm = normalizeSearch(quickReplyQuery);
  const visibleQuickReplies = quickReplies.filter(reply => normalizeSearch(reply.shortcut + " " + reply.text).includes(quickReplyTerm));
  useEffect(()=>{if(!focused)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setFocused(false);};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[focused]);
  const draft = chat ? localOrderDraft(chat) : null;
  const evidence=chat&&queue?.actor.admin?latestChatEvidence(chat.messages):null;
  const selectedPriority=chat?chatQueuePriority(chat,queueClock):null;
  const canWrite = Boolean(queue?.actor.admin || (chat && queue?.actor.writeSectors.includes(chat.sector)));
  async function markAnswered(item: ChatConversation) {
    const scope = viewGeneration.current;
    const inbound = latestChatInbound(item);
    if (!queue || !inbound || rowCompletion.current || dismissRun.current !== null || !canMarkChatAnswered(queue.actor,item,queueClock)) return;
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
  const canCompleteRow=(item:ChatConversation)=>Boolean(queue&&(queue.actor.admin||queue.actor.writeSectors.includes(item.sector))&&(queue.actor.admin||!item.assignee||item.assignee===queue.actor.username));
  async function completeQueueRow(item:ChatConversation){
    if(!queue||rowCompletion.current||busy||dismissBusy||!canCompleteRow(item)||item.companyId!==companyId)return;
    const attended=isChatAttended(item),scope=viewGeneration.current;
    if(!attended&&(drafts[item.phone+":reply"]?.trim()||drafts[item.phone+":note"]?.trim())){setFeedback("Há um rascunho pendente. Envie ou limpe antes de concluir.");return;}
    rowCompletion.current=true;setBusy(true);setRowCompleting(item.phone);setFeedback("");
    try{
      const response=await fetch("/api/atendimento",{method:"POST",headers:{...requestHeaders(),"Content-Type":"application/json"},body:JSON.stringify({action:attended?"reopenAttended":"markAttended",phone:item.phone,inboundId:latestChatInbound(item)?.id||"",requestId:crypto.randomUUID()})});
      const data=await response.json();if(scope!==viewGeneration.current)return;
      if(!response.ok||!data.saved)throw new Error(data.error||"Alteração não confirmada. Atualize a fila.");
      if(data.item?.phone===item.phone&&data.item?.companyId===companyId){const updated=data.item as ChatConversation;setQueue(previous=>previous&&({...previous,items:previous.items.map(row=>row.phone===updated.phone&&row.revision<=updated.revision?updated:row)}));}
      if(!attended&&selection.current===item.phone)selectConversation("");
      if(attended&&selection.current===item.phone)void loadChat(item.phone);
      setFeedback(attended?"Atendimento reaberto.":"Atendimento concluído. Histórico preservado em Atendidos.");await loadQueue();
    }catch(error){if(scope===viewGeneration.current){setFeedback(error instanceof Error?error.message:"Alteração não confirmada. Atualize a fila.");void loadQueue();}}
    finally{rowCompletion.current=false;setRowCompleting("");if(scope===viewGeneration.current)setBusy(false);}
  }
  function answerButton(item: ChatConversation, className?: string, short = false) {
    if (!queue || !canMarkChatAnswered(queue.actor,item,queueClock)) return null;
    const label = isClosingThanks(latestChatInbound(item)) ? "Dispensar agradecimento" : "Marcar como respondida";
    return <button type="button" className={className} aria-label={`${label}: ${displayChatContactName(item)}`}
      title={`${label} (sem enviar mensagem)`} disabled={busy || dismissBusy}
      onClick={()=>void markAnswered(item)}><CheckCheck size={16} aria-hidden="true"/>{!short && label}</button>;
  }
  async function distributeQueue() {
    if (!queue?.actor.admin || distributionBusy) return;
    const plan = planQueueDistribution(queue.items, Date.now(), serviceLevelSettings, queue.settings.businessHours);
    if (!plan.length) { setFeedback(serviceLevelSettings.agents.length ? "Nenhuma conversa aguardando sem responsável nos setores dos atendentes cadastrados." : "Cadastre os atendentes e seus setores em Configurações > Metas de resposta (SLA) para distribuir a fila."); return; }
    if (!window.confirm(`Distribuir ${plan.length} conversa(s)?\n\n${plan.slice(0,12).map(row=>`• ${queue.items.find(chat=>chat.phone===row.phone)?.name || row.phone} → ${row.displayName} (${row.reason})`).join("\n")}${plan.length>12?"\n…":""}`)) return;
    setDistributionBusy(true); setFeedback("");
    let done = 0; const failures: string[] = [];
    for (const row of plan) {
      try {
        const response = await fetch("/api/atendimento", { method:"POST", headers:{...requestHeaders(),"Content-Type":"application/json"}, body:JSON.stringify({ phone:row.phone, action:"assign", text:row.username, requestId:crypto.randomUUID() }) });
        const data = await response.json().catch(()=>({}));
        if (!response.ok) throw new Error(data.error || "falhou");
        done++;
      } catch (error) { failures.push(`${row.phone}: ${error instanceof Error ? error.message : "falhou"}`); }
    }
    setDistributionBusy(false);
    setFeedback(`${done} conversa(s) distribuída(s).${failures.length ? ` ${failures.length} não puderam ser distribuídas: ${failures.slice(0,3).join("; ")}` : ""}`);
    await loadQueue();
  }
  async function command(action: string, extra: Record<string, unknown> = {}) {
    const scope=viewGeneration.current;
    if (!chat || !queue || rowCompletion.current) return;
    if(action==="markAttended"&&(drafts[chat.phone+":reply"]?.trim()||drafts[chat.phone+":note"]?.trim())){setFeedback("Há um rascunho pendente. Envie ou limpe antes de marcar como atendido.");return;}
    const activeQuote=action==="send"&&replyQuote?.phone===chat.phone?replyQuote:null;
    const legacy=action==="send"&&hasLegacyWhatsAppHistory(chat);
    if(action==="send"&&!principalNumber){setFeedback("Número de origem não confirmado.");return;}
    if(legacy&&!window.confirm("Este histórico tem mensagens antigas de origem não comprovada. Enviar pelo número "+formatWhatsAppNumber(principalNumber)+"?"))return;
    const body = { phone: chat.phone, action, ...extra,...(action==="send"?{expectedAccountNumber:principalNumber,legacyConfirmed:legacy}:{}),...(activeQuote?{quoteId:activeQuote.id,quoteDirection:activeQuote.direction}:{}) };
    const key = JSON.stringify(body);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    setBusy(true); setFeedback("");
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...body, requestId: pending.current.id }) });
      const data = await response.json(); if(scope!==viewGeneration.current)return;
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setFeedback(data.message || "Alteração efetuada.");
      if (data.saved || data.status === "accepted") { if(action==="send")setReplyQuote(null); pending.current = null; if ((action === "note" || action === "send") && typeof extra.text === "string") updateDraft(chat.phone, action === "note", previous => previous === extra.text ? "" : previous); }
      if(action==="markAttended"&&data.saved){selectConversation("");chooseQuickQueue("all");setFeedback("Atendimento concluído. Histórico preservado em Atendidos.");}else if(action==="reopenAttended"&&data.saved){chooseQuickQueue("all");await loadChat(chat.phone);setFeedback("Atendimento reaberto.");}else if (action === "transfer") { selectConversation(""); } else await loadChat(chat.phone);
      await loadQueue();
    } catch (error) { if(scope!==viewGeneration.current)return; setFeedback(error instanceof Error ? error.message : "Solicitação sem confirmação. Confira o histórico antes de repetir."); }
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
      setWebmailOpen(false);setSector("Todos");setWorkFilter("all");setQueueFilters({from:"",to:"",media:""}); setMine(false); setWaitingOnly(false);
      await loadQueue();
      if(scope!==viewGeneration.current)return;
      selectConversation(data.phone);
    } catch (error) { if(scope!==viewGeneration.current)return;
      setStartNotice(error instanceof Error ? error.message : "Não foi possível consultar o WhatsApp.");
    } finally { if(scope===viewGeneration.current)setStartBusy(false); }
  }
  // Carteira para retorno: confere o WhatsApp sem enviar nada, abre a conversa e deixa o texto sugerido no campo.
  async function startReturnConversation(phone: string, suggestion: string) {
    const scope=viewGeneration.current;
    const response = await fetch("/api/atendimento/iniciar", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
    const data: {error?:string;phone?:string;exists?:boolean;optOut?:boolean} = await response.json();
    if (scope!==viewGeneration.current) return;
    if (!response.ok || !data.exists || !data.phone) throw new Error(data.error || "O WhatsApp não confirmou o número.");
    if (data.optOut) throw new Error("Este cliente pediu para não receber mensagens. A conversa não foi aberta.");
    const target = data.phone;
    updateDraft(target, false, previous => previous.trim() ? previous : suggestion);
    setWebmailOpen(false); setSearch(""); setSector("Todos"); setWorkFilter("all"); setMine(false); setWaitingOnly(false);
    await loadQueue();
    if (scope!==viewGeneration.current) return;
    selectConversation(target); setTab("Atendimentos");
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
  return <main data-proar-appearance={darkMode?"dark":"light"} className={`proar-ui-surface proar-ui-attendance ${styles.workspace} ${darkMode ? styles.workspaceDark : ""} ${focused ? styles.workspaceFocused : ""}`} aria-busy={loading || busy} data-proar-inbox-focus={Boolean(queue&&!webmailOpen&&(tab==="Atendimentos"||tab==="Outros WhatsApps"))} data-workspace-focused={focused} data-mobile-menu-open={mobileMenu} data-mobile-tools-open={mobileTools} data-workspace-area={webmailOpen?"E-mail":tab} data-contact-open={Boolean(selected)&&!showPreferred&&!preferredUnavailable} data-phone-view={queue&&tab==="Atendimentos"&&!webmailOpen&&!showPreferred&&!preferredUnavailable?mobilePane:undefined}>
    {queue&&<aside id="proar-mobile-central-menu" className={styles.inboxRail} aria-label="Menu lateral" onKeyDown={event=>{if(event.key==="Escape"){setMobileMenu(false);}}} onClick={event=>{if((event.target as HTMLElement).closest("button,a")){setMobileMenu(false);if((event.target as HTMLElement).closest("nav"))setFeedback("");}}}><button type="button" className={styles.mobileMenuClose} aria-label="Fechar menu" onClick={()=>setMobileMenu(false)}>×</button>
      <Link className={styles.inboxRailLogo} href="/" aria-label="Voltar ao ProAR" title="Voltar ao ProAR"><Headphones size={21} aria-hidden="true"/></Link>
      <nav aria-label="Áreas da central" className={styles.inboxRailLinks}>
        <span className={styles.inboxRailGroup}>Atendimento</span>
        <button type="button" aria-label="Caixa principal" title="Caixa principal" data-proar-brand="azul-turquesa" aria-current={!webmailOpen&&tab==="Atendimentos"&&!physicalInbox?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab("Atendimentos");setPhysicalInbox(false);setCrmChannelTarget(null);setDirectChannel(null);setInboxChannel("whatsapp");setMobilePane("fila");}}><span className={styles.inboxRailIcon}><Inbox size={18}/></span><span className={styles.inboxRailLabel}>{confirmedAccounts.find(a=>a.accountNumber===defaultAccountNumber)?.label||"Caixa de entrada"}</span>{badgeFor(defaultChannel)}</button>
        {secondaryAccounts.map(a=><button key={a.channel} type="button" title={formatWhatsAppNumber(a.accountNumber)} data-proar-brand="esmeralda" aria-current={!webmailOpen&&((a.channel==="principal"&&tab==="Atendimentos"&&physicalInbox)||(tab==="Outros WhatsApps"&&directChannel===a.channel))?"page":undefined} onClick={()=>{setWebmailOpen(false);setInboxChannel("whatsapp");setMobilePane("fila");if(a.channel==="principal"){setDirectChannel(null);setPhysicalInbox(true);setTab("Atendimentos");}else if(a.channel==="2"||a.channel==="3"||a.channel==="4"){setCrmChannelTarget(null);setDirectChannel(a.channel);setTab("Outros WhatsApps");}}}><span className={styles.inboxRailIcon}><MessageSquare size={18}/></span><span className={styles.inboxRailLabel}>{a.label||formatWhatsAppNumber(a.accountNumber)}</span>{badgeFor(a.channel)}</button>)}
        {queue.actor.admin&&<button type="button" aria-label="Grupos" title="Grupos" data-proar-brand="violeta" aria-current={!webmailOpen&&tab==="Grupos"?"page":undefined} onClick={()=>{setWebmailOpen(false);setGroupChannel((confirmedAccounts.find(a=>a.accountNumber===defaultAccountNumber)?.channel as typeof groupChannel)||"principal");setTab("Grupos");}}><span className={styles.inboxRailIcon}><UsersRound size={18}/></span><span className={styles.inboxRailLabel}>Grupos</span></button>}
        <button type="button" title="E-mail" aria-label="E-mail" data-proar-brand="azul-oceano" aria-current={webmailOpen?"page":undefined} onClick={()=>openBox(true)}><span className={styles.inboxRailIcon}><Mail size={18} aria-hidden="true"/></span><span className={styles.inboxRailLabel}>E-mail</span>{mailInbox.state==="ready"&&unreadMail>0&&<span className={styles.inboxRailBadge} title={`${unreadMail} não lidos nos e-mails recentes carregados${mailInbox.unavailable?" (consulta parcial)":""}`}>{unreadMail>99?"99+":unreadMail}{mailInbox.unavailable&&unreadMail<=99?"+":""}</span>}</button>
        <span className={styles.inboxRailGroup}>Vendas e ferramentas</span>
        {mainTabs.filter(item=>item==="CRM"||item==="Ações no sistema").map(item=>{const Icon=item==="Ações no sistema"?Zap:tabIcons[item];const label=item==="CRM"?"Funil (CRM)":item;
          return <button key={item} type="button" title={label} aria-label={label} data-proar-brand={railBrand[item]} aria-current={!webmailOpen&&tab===item?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab(item);}}><span className={styles.inboxRailIcon}><Icon size={18} aria-hidden="true"/></span><span className={styles.inboxRailLabel} aria-hidden="true">{label}</span></button>;
        })}
        {queue.actor.admin&&<button type="button" title="Prospecção IA" aria-label="Prospecção IA" data-proar-brand={adminBrand["Prospecção IA"]} aria-current={!webmailOpen&&tab==="Prospecção IA"?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab("Prospecção IA");}}><span className={styles.inboxRailIcon}><Radar size={18} aria-hidden="true"/></span><span className={styles.inboxRailLabel} aria-hidden="true">Prospecção IA</span></button>}
        {queue.actor.admin&&<button type="button" title="Automações" aria-label="Automações" data-proar-brand="rosa" aria-current={!webmailOpen&&tab==="Automações"?"page":undefined} onClick={()=>{setWebmailOpen(false);setTab("Automações");}}><span className={styles.inboxRailIcon}><Workflow size={18} aria-hidden="true"/></span><span className={styles.inboxRailLabel} aria-hidden="true">Automações</span></button>}
      </nav>
      {queue.actor.admin&&<details className={styles.inboxRailMenu} onKeyDown={event=>{if(event.key==="Escape"&&event.currentTarget.open){event.currentTarget.open=false;event.currentTarget.querySelector("summary")?.focus();event.stopPropagation();}}}>
        <summary title="Administração" aria-label="Administração" data-proar-brand="cobre"><span className={styles.inboxRailIcon}><Settings2 size={18} aria-hidden="true"/></span><span className={styles.inboxRailLabel} aria-hidden="true">Administração</span></summary>
        <nav aria-label="Ferramentas administrativas" className={styles.inboxRailMenuPanel}>
          <strong>Administração</strong><button type="button" className={styles.mobileAdminClose} aria-label="Fechar administração" title="Fechar administração" onClick={event=>{event.stopPropagation();const menu=event.currentTarget.closest("details");if(menu){menu.open=false;menu.querySelector("summary")?.focus();}}}>×</button>
          {adminTabs.filter(item=>item!=="Automações"&&item!=="Prospecção IA").map(item=>{const Icon=tabIcons[item];return <button key={item} type="button" data-proar-brand={adminBrand[item]} aria-current={!webmailOpen&&tab===item?"page":undefined} onClick={event=>{const menu=event.currentTarget.closest("details");if(menu){menu.open=false;menu.querySelector("summary")?.focus();}setWebmailOpen(false);setTab(item);}}><span className={styles.inboxRailIcon}><Icon size={15} aria-hidden="true"/></span>{item==="Assistente local"?"Assistente":item==="Conexão"?"Conexão WhatsApp":item}</button>;})}
          <button type="button" data-proar-brand="esmeralda" onClick={event=>{const menu=event.currentTarget.closest("details");if(menu)menu.open=false;setCrmChannelTarget(null);setDirectChannel(null);setTab("Outros WhatsApps");setWebmailOpen(false);}}><span className={styles.inboxRailIcon}><MessageSquare size={15} aria-hidden="true"/></span> Contas de WhatsApp</button><Link href="/atendimento/pendencias" data-proar-brand="hortela"><span className={styles.inboxRailIcon}><Bell size={15} aria-hidden="true"/></span> Pendências do dia</Link>
        </nav>
      </details>}
      <span className={styles.inboxRailOperator} title={queue.actor.displayName} aria-label={queue.actor.displayName}>{initials(queue.actor.displayName)}</span>
    </aside>}
    <div className={`${styles.content} ${styles.clearWorkspace}${queue?" "+styles.withInboxRail:""}`}>
    <header className={styles.header} data-proar-section-header="true">{queue&&<button type="button" className={styles.mobileMenuButton} aria-label="Abrir menu da central" aria-controls="proar-mobile-central-menu" aria-expanded={mobileMenu} onClick={()=>{setMobileTools(false);setMobileMenu(value=>!value);}}><Menu size={22} aria-hidden="true"/></button>}<div><div className={styles.breadcrumb}><Link href="/" aria-label="Voltar ao ProAR"><ArrowLeft size={13} aria-hidden="true"/> ProAR</Link><ChevronRight size={12} aria-hidden="true"/><span>Atendimento</span></div><ProarModuleTitle icon={Headphones} moduleName="Atendimento" tone="cyan">{webmailOpen?"E-mail":tab==="Grupos"?"Grupos de WhatsApp":activeAccount?accountTitle:tab==="Outros WhatsApps"?"Contas de WhatsApp":tab==="Atendimentos"?"Caixa de entrada":tab==="CRM"?"CRM comercial":tab==="Ações no sistema"?"Ações no sistema":tab==="Prospecção IA"?"Vendas e prospecção":tab==="Automações"?"Automações":tab==="Assistente local"?"ProAR IA":tab==="Lembretes"?"Lembretes":tab==="Conexão"?"Conexões e recebimento":"Central de atendimento"}</ProarModuleTitle>{queue&&tab==="Atendimentos"&&!showPreferred&&!preferredUnavailable&&!webmailOpen&&<small className={styles.mobileChannelIdentity}>{principalNumber?formatWhatsAppNumber(principalNumber):"Número não confirmado"}</small>}</div>{queue&&<button type="button" className={styles.mobileToolsButton} aria-label="Mais ferramentas da central" aria-expanded={mobileTools} onClick={()=>{setMobileMenu(false);setMobileTools(value=>!value);}}><EllipsisVertical size={22} aria-hidden="true"/></button>}<div className={styles.headerActions}><span id="proar-header-assistant-dock" className={styles.headerContextDock}/><span id="proar-header-guide-dock" className={styles.headerContextDock}/><span className={styles.company}><Building2 size={15}/>{settings?.companyName || "Sua empresa"}</span><div className={styles.operator}>{queue?<SessionLockButton/>:<span className={styles.avatar}><UserRound size={17}/></span>}<span><b>{queue?.actor.displayName || (loading ? "Carregando…" : "Acesse sua conta")}</b><small>{queue?(queue.actor.jobTitle||"Cargo não informado"):"Acesso por empresa"}</small></span></div><button type="button" className={styles.themeToggle} onClick={toggleTheme} aria-pressed={darkMode} aria-label={darkMode?"Ativar tema claro":"Ativar tema escuro"} title={darkMode?"Mudar para tema claro":"Mudar para tema escuro"}>{darkMode?<Sun size={16}/>:<Moon size={16}/>}<span>{darkMode?"Claro":"Escuro"}</span></button>{queue&&<button className={styles.focusToggle} aria-pressed={focused} aria-label={focused?"Sair do modo foco":"Ativar modo foco"} onClick={()=>{if(!focused&&chat){setAssistantOpen(false);setMobilePane("conversa");}setFocused(!focused);}} title={focused?"Sair do modo foco (Esc)":"Ampliar conversa e recolher ficha lateral"}>{focused?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{focused?"Sair do foco":"Modo foco"}</span></button>}{queue&&<TeamPresence key={companyId+":"+queue.actor.username} companyId={companyId}/>}{queue&&<InboxAlerts key={JSON.stringify([queue.companyId,queue.actor.username,queue.actor.admin])} companyId={companyId} chats={queue.items} inbox={mailInbox} onOpenChat={phone=>{setWebmailOpen(false);setInboxChannel("whatsapp");setTab("Atendimentos");selectConversation(phone);}} onOpenMail={openMail} onOpenBox={()=>openBox(true)}/>}{queue&&!webmailOpen&&tab!=="Grupos"&&<button className={styles.refresh} disabled={busy || loading} title="Atualizar atendimentos" onClick={() => void loadQueue()}><RefreshCw size={16}/><span>Atualizar</span></button>}</div></header>
    <div className={styles.channelLayout} data-email={webmailOpen} data-ready={!!queue} data-desk-overview={!!queue&&tab==="Atendimentos"&&!webmailOpen&&!focused&&!showPreferred&&!preferredUnavailable}>
    <div className={styles.operationalPane} hidden={webmailOpen && !!queue}>
    {queue&&loadError&&<p className={styles.loadError} role="alert">{loadError}</p>}
    {queue&&feedback&&<p className={styles.feedback} data-tone={feedbackTone} data-status-tone={feedbackTone==="change"?"info":feedbackTone} role={feedbackTone==="error"?"alert":"status"} aria-live={feedbackTone==="error"?"assertive":"polite"}><span aria-hidden="true">{feedbackTone==="error"?<AlertTriangle size={16}/>:feedbackTone==="success"?<CheckCircle2 size={16}/>:<Info size={16}/>}</span>{feedback}</p>}
    {!queue&&<div className={styles.initialView}><section className={styles.loginEmpty} aria-label="Acesso à central"><span className={styles.emptyIcon}><Headphones size={30} aria-hidden="true"/></span><h2>{loading?"Preparando sua central":signedOut?"Entre para acessar o atendimento":accessDenied?"Acesso não liberado":"Não foi possível carregar a central"}</h2><p>{loading?"Carregando as configurações da empresa e suas permissões de atendimento.":signedOut?"Use sua conta do ProAR para abrir as conversas e ferramentas da sua empresa.":accessDenied?loadError:"Tente carregar novamente. Se o problema continuar, volte ao ProAR."}</p>{!loading&&<div className={styles.landingActions}>{signedOut?<Link className={styles.primaryCta} href="/">Entrar no ProAR <ChevronRight size={16} aria-hidden="true"/></Link>:<><button className={styles.primaryCta} type="button" onClick={()=>void loadQueue()}>Tentar novamente <RefreshCw size={16} aria-hidden="true"/></button><Link className={styles.secondaryCta} href="/">Voltar ao ProAR</Link></>}</div>}</section></div>}
    {queue && tab === "Atendimentos" && !webmailOpen && !showPreferred && !preferredUnavailable && <>{!webmailOpen&&!focused&&inboxChannel!=="email"&&receptionSignal?.tone==="warning"&&<section className={styles.inboxReceptionBanner} aria-label="Atenção ao recebimento do WhatsApp"><AlertTriangle size={17} aria-hidden="true"/><div><strong>{receptionSignal.title}</strong><small>{receptionSignal.detail}{receptionSignal.lastInbound? ` Última: ${stamp(receptionSignal.lastInbound)}.`:""}</small></div><button type="button" onClick={()=>{setWebmailOpen(false);setTab("Conexão");}}>Ver diagnóstico <ChevronRight size={14} aria-hidden="true"/></button></section>}{!webmailOpen&&!focused&&<details className={styles.supervisionDisclosure}><summary><ListFilter size={15} aria-hidden="true"/> Supervisão da fila <span>{queueSummary.waiting} aguardando{queue.hasMore?" · fila parcial":""}</span></summary><section className={styles.deskOverview} aria-label="Resumo da central — registros carregados"><article data-overview="mail"><span className={styles.overviewIcon}><MessageSquare size={21} aria-hidden="true"/></span><div><small>Conversas</small><strong>{channelCounts.all}</strong><span>Registros carregados{queue.hasMore?" · parcial":""}</span><button className={styles.metricLink} type="button" onClick={()=>showOverviewQueue("all")}>Ver todas <ChevronRight size={12} aria-hidden="true"/></button></div></article><article data-overview="waiting"><span className={styles.overviewIcon}><Clock3 size={21} aria-hidden="true"/></span><div><small>Aguardando</small><strong>{queueSummary.waiting}</strong><span>Resposta humana no WhatsApp</span><button className={styles.metricLink} type="button" onClick={()=>showOverviewQueue("waiting")}>Abrir fila <ChevronRight size={12} aria-hidden="true"/></button></div></article>{queue.actor.admin&&<article data-overview="sla"><span className={styles.overviewIcon}><AlertTriangle size={21} aria-hidden="true"/></span><div><small>SLA vencido</small><strong>{unknownSla&&!loadedSlaBreaches?"—":loadedSlaBreaches}</strong><span>{unknownSla?unknownSla+" sem SLA calculado · ":""}{loadedThirtyMinutes} aguardando mais de 30 min úteis</span><button className={styles.metricLink} type="button" onClick={()=>showOverviewQueue("sla")}>Ver atrasos <ChevronRight size={12} aria-hidden="true"/></button></div></article>}<article data-overview="unread"><span className={styles.overviewIcon}><Mail size={21} aria-hidden="true"/></span><div><small>E-mail</small><strong>{mailInbox.state==="unavailable"||mailInbox.state==="loading"?"—":mailInbox.items.filter(item=>item.unread).length}</strong><span>{mailInbox.unavailable?"Caixa parcialmente indisponível":mailInbox.state==="unavailable"?"Consulta indisponível":mailInbox.state==="loading"?"Consultando contas":!mailInbox.connected?"Nenhuma conta neste usuário":"Não lidos recentes"}</span><button className={styles.metricLink} type="button" onClick={()=>openBox(true)}>Abrir e-mail <ChevronRight size={12} aria-hidden="true"/></button></div></article></section>{inboxChannel!=="email" && nextChat && !loadError && !focused && <section className={styles.nextChat} aria-label="Próxima ação no atendimento">
      <span className={styles.nextChatIcon} aria-hidden="true"><MessageSquare size={17}/></span>
      <div><button type="button" className="outline-btn" disabled={distributionBusy} onClick={()=>void distributeQueue()}>{distributionBusy?"Distribuindo…":"Distribuir fila por setor e SLA"}</button></div><div><h2>Conversa mais antiga sem resposta humana</h2><p><strong data-proar-client-name="">{displayChatContactName(nextChat.chat)}</strong> · {nextChat.chat.sector} · {chatWaitingLabel(nextChat.elapsedMinutes)}</p>
        {queue.hasMore && <small>Entre as conversas carregadas com os filtros atuais.</small>}</div>
      <div className={styles.nextChatActions}><button type="button" onClick={()=>selectConversation(nextChat.chat.phone)}>Abrir conversa <ChevronRight size={15} aria-hidden="true"/></button>{answerButton(nextChat.chat)}</div>
    </section>}{inboxChannel!=="email"&&queue.actor.canWrite&&<div className={styles.eligibleQueueAction}><button type="button" disabled={!nextEligible||busy||loading} onClick={()=>{if(nextEligible){setWebmailOpen(false);setInboxChannel("whatsapp");selectConversation(nextEligible.chat.phone);}}}><Zap size={15} aria-hidden="true"/> Próximo para mim <span>{eligibleQueue.length}</span></button><small>{queue.hasMore?"Fila carregada (parcial)":"Fila carregada"} · por setor e prioridade</small></div>}</details>}<nav className={styles.mobileNav} aria-label="Visão do atendimento"><button aria-pressed={mobilePane==="fila"} onClick={()=>setMobilePane("fila")}>Fila {unifiedRows.length}</button><button disabled={!selected} aria-pressed={mobilePane==="conversa"} onClick={()=>setMobilePane("conversa")}>Conversa</button><button disabled={!chat} aria-pressed={mobilePane==="ficha"} onClick={()=>{setAssistantOpen(true);setMobilePane("ficha");}}>Ficha</button></nav><div data-pane={mobilePane} data-context-open={assistantOpen} className={`${styles.desk} ${!chat ? styles.deskIdle : ""} ${!assistantOpen ? styles.deskCollapsed : ""}`}>
      <aside className={styles.queue} aria-label="Caixa de entrada"><div className={styles.queueControls} data-mobile-queue-controls><InboxQueueTitle className={styles.queueTitle} count={unifiedRows.length} scope={(principalNumber ? `${principalLabel || "WhatsApp"} · ${formatWhatsAppNumber(principalNumber)}` : "Número de origem não confirmado")+` · ${queue.items.length} carregadas${queue.hasMore?" (fila parcial)":""}`} canOpen={queue.actor.admin||queue.actor.writeSectors.includes("Geral")} open={showNew} openLabel="Nova conversa no WhatsApp" onOpen={()=>{setInboxChannel("whatsapp");setShowNew(v=>!v);if(queuePanel.current)queuePanel.current.scrollTop=0;}}/>
      <div hidden={Boolean(activeAccount)} className={styles.channelFilters} role="group" aria-label="Canal da caixa de entrada">{([{key:"all",label:"Todos"},{key:"whatsapp",label:"WhatsApp"},{key:"email",label:"E-mail"}] as const).map(channel=><button key={channel.key} type="button" data-channel={channel.key} aria-pressed={inboxChannel===channel.key} onClick={()=>{setInboxChannel(channel.key);setShowNew(false);}}>{channel.key==="whatsapp"?<MessageSquare size={13} aria-hidden="true"/>:channel.key==="email"?<Mail size={13} aria-hidden="true"/>:<Inbox size={13} aria-hidden="true"/>}<span className={styles.channelLabel}>{channel.label}</span><span className={styles.channelCount} title="Registros carregados">{channel.key==="email"&&(mailInbox.state==="unavailable"||mailInbox.state==="loading")?"—":channelCounts[channel.key]}</span></button>)}</div>
      <InboxQueueSearch className={styles.searchField} inputRef={queueSearch} aria-label="Buscar atendimento" onKeyDown={event=>{
        if (event.key !== "Enter" || event.nativeEvent.isComposing || !unifiedRows[0]) return;
        event.preventDefault();
        const first=unifiedRows[0];
        if(first.channel==="email")openMail(first.mail);else{setWebmailOpen(false);openQueueResult(first.chat);}
      }} value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar conversa"/>
      {inboxChannel!=="email"&&<><InboxQuickFilters className={styles.quickQueuePills} ariaLabel="Filtros rápidos da caixa de entrada" onSelect={chooseQuickQueue} filters={[
        {key:"all",label:"Todas",count:activeQueueItems.length,pressed:!onlyWhatsAppFilters},
        {key:"mine",label:"Minhas",count:activeQueueItems.filter(item=>item.assignee===queue.actor.username).length,pressed:mine&&!advancedQueueFilters},
        {key:"waiting",label:"Aguardando",count:queueSummary.waiting,tone:"waiting",pressed:waitingOnly&&!advancedQueueFilters},
        {key:"unread",label:"Não lidas",count:activeQueueItems.filter(chatUnread).length,tone:"unread",pressed:workFilter==="unread"&&!mine&&!waitingOnly&&!supervisorOnly},
        {key:"pinned",label:"Fixadas",count:activeQueueItems.filter(item=>Boolean(item.pinnedAt)).length,tone:"pinned",pressed:workFilter==="pinned"&&!mine&&!waitingOnly&&!supervisorOnly}
      ]}/><InboxAttendedFilter count={attendedQueueCount} active={workFilter==="attended"} onToggle={()=>chooseQuickQueue(workFilter==="attended"?"all":"attended")}/><InboxQueueSettings sector={sector} sectors={visibleChatSectors(queue.actor)} onSector={setSector} order={recentFirst?"recent":"priority"} onOrder={value=>{setRecentFirst(value==="recent");setSupervisorOnly(false);setWaitingOnly(false);}} sectorLabel="Filtrar setor" orderLabel="Ordenar conversas" step={operationalStep} stepCounts={operationalStepCounts(activeQueueItems.filter(item=>sector==="Todos"||item.sector===sector),queueClock)} onStep={value=>{setOperationalStep(value);setMine(false);setWaitingOnly(false);setSupervisorOnly(false);setWorkFilter("all");setInboxChannel("whatsapp");}}/></>}
      </div>

      <div ref={queuePanel} className={styles.queueList}>
        {inboxChannel!=="email"&&<>{showNew&&(queue.actor.admin || queue.actor.writeSectors.includes("Geral")) && <form className={styles.newContact} onSubmit={event=>void startConversation(event)}>
          <label htmlFor="chatdesk-new-phone">Nova conversa por número</label>
          <div className={styles.newContactRow}>
            <input id="chatdesk-new-phone" type="tel" inputMode="tel" autoComplete="off" placeholder="(17) 99999-9999" value={newPhone} maxLength={22} onChange={event=>{setNewPhone(event.target.value);setStartNotice("");}} required/>
            <button type="submit" disabled={startBusy || !newPhone.trim()}>{startBusy ? "Verificando…" : "Verificar e abrir"}</button>
          </div>
          <small>Consulta o WhatsApp conectado desta empresa. Não envia mensagem automaticamente.</small>
          {startNotice && <p role="status" className={styles.newContactNotice}>{startNotice}</p>}
        </form>}<details className={styles.whatsAppFilters}><summary><ListFilter size={15} aria-hidden="true"/> Mais filtros <span>{advancedQueueFilters?"Ativos":""}</span></summary><details><summary>Filtrar mensagens da fila{queueFilterActive ? " • ativo" : ""}</summary>
          <label>De <input type="date" value={queueFilters.from} onChange={event=>setQueueFilters({...queueFilters,from:event.target.value})}/></label>
          <label>Até <input type="date" value={queueFilters.to} onChange={event=>setQueueFilters({...queueFilters,to:event.target.value})}/></label>
          <label>Anexo <select value={queueFilters.media} onChange={event=>setQueueFilters({...queueFilters,media:event.target.value})}><option value="">Todos</option><option value="foto">Foto</option><option value="áudio">Áudio</option><option value="vídeo">Vídeo</option><option value="documento">Documento</option></select></label>
          <button type="button" onClick={()=>setQueueFilters({from:"",to:"",media:""})}>Limpar filtros de mensagens</button>
        </details>
        {invalidQueueDates && <p role="alert">A data inicial deve vir antes da final ou ser igual a ela.</p>}<div className={styles.filters}><select aria-label="Situação do atendimento" value={workFilter} onChange={event=>setWorkFilter(event.target.value as WorkFilter)}>{Object.entries(workFilters).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>{queue.actor.admin&&!loadError&&<section className={styles.supervisorQueue} aria-label="Supervisão de respostas">
          <div><b>Sem resposta ao cliente</b><small>{supervisorWaiting.length} na fila • {supervisorOverdue.length} no limite selecionado</small></div>
          <label>Tempo corrido mínimo<select value={responseTime} onChange={event=>setResponseTime(Number(event.target.value))}><option value={0}>Qualquer tempo</option><option value={5}>5 minutos</option><option value={15}>15 minutos</option><option value={30}>30 minutos</option><option value={60}>1 hora</option></select></label>
          <button type="button" aria-pressed={supervisorOnly} onClick={()=>{setMine(false);setWaitingOnly(false);setSupervisorOnly(value=>!value);}}>{supervisorOnly?"Remover filtro sem resposta":"Mostrar sem resposta"}</button>
          <small>Contagem das conversas carregadas com os filtros atuais.{queue.hasMore?" Carregue mais para ampliar a busca.":""}</small>
        </section>}</details></>}<div className={styles.priorityBar} data-mobile-active={advancedQueueFilters||supervisorOnly||waitingOnly||mine||workFilter!=="all"||recentFirst||sector!=="Todos"||operationalStep!=="all"}><ListFilter size={16} aria-hidden="true"/><strong>{supervisorOnly&&queue.actor.admin?"Espera mais antiga":waitingOnly?"Aguardando resposta humana":workFilter==="sla"?"SLA fora do prazo":workFilter==="unread"?"Não lidas":workFilter==="pinned"?"Fixadas":recentFirst?"Mais recentes":"Por prioridade"}</strong>{inboxChannel==="email"&&<button type="button" aria-pressed={recentFirst} onClick={()=>{setRecentFirst(value=>!value);setSupervisorOnly(false);setWaitingOnly(false);}}> {recentFirst?"Por prioridade":"Mais recentes"} </button>}<small>{queue.items.length} carregadas{queue.hasMore?" · fila parcial":""}</small></div>
        {inboxChannel!=="whatsapp"&&(mailInbox.unavailable>0||mailInbox.state==="unavailable")&&<small className={styles.queueScope}>Consulta de e-mail indisponível ou parcial. As conversas de WhatsApp continuam visíveis.</small>}
        {inboxChannel==="all"&&onlyWhatsAppFilters&&<small className={styles.queueScope}>Os filtros de atendimento ativos mostram só WhatsApp.</small>}
        {inboxChannel==="email"&&!mailInbox.connected&&mailInbox.state!=="loading"&&mailInbox.state!=="unavailable"&&<button type="button" onClick={()=>openBox()}>Conectar caixa de e-mail</button>}
        {!unifiedRows.length && <div className={styles.queueEmpty}><span><Inbox size={26}/></span><b>{search || queueFilterActive || mine || waitingOnly || supervisorOnly || sector !== "Todos" || workFilter !== "all" || operationalStep!=="all" ? "Nenhum resultado" : "Sua fila está organizada"}</b><p>{inboxChannel==="email"?(mailInbox.state==="unavailable"?"Não foi possível consultar o e-mail. Abra a caixa para conferir.":mailInbox.state==="loading"?"Consultando contas de e-mail…":!mailInbox.connected?"Nenhuma conta conectada neste usuário.":"Nenhum e-mail recente neste filtro. Abra a caixa completa para consultar os mais antigos."):supervisorOnly ? "Nenhuma conversa carregada atingiu esse tempo de espera." : search || queueFilterActive || mine || waitingOnly || sector !== "Todos" || workFilter !== "all" ? "Experimente outro termo ou ajuste os filtros para encontrar o atendimento." : "Não há conversas disponíveis nesta fila. Confira a conexão se mensagens esperadas não aparecerem."}</p>{inboxChannel!=="email"&&queue.actor.admin && workFilter === "all" && !search && <button type="button" onClick={() => setTab("Conexão")}><Plug size={14}/> Configurar WhatsApp</button>}{(search || queueFilterActive || mine || waitingOnly || supervisorOnly || sector !== "Todos" || workFilter !== "all") && <button type="button" onClick={()=>{setSearch("");chooseQuickQueue("all");setWebmailOpen(false);}}><RefreshCw size={14}/> Limpar busca e filtros</button>}</div>}
        {unifiedRows.map(entry => {
          if(entry.channel==="email"){
            const item=entry.mail;
            const chosen=webmailOpen&&!fullMailbox&&mailSelection?.accountId===item.accountId&&mailSelection.validity===item.validity&&mailSelection.uid===item.uid;
            return <Fragment key={item.accountId+":"+item.validity+":"+item.uid}><div className={styles.queueCard} data-channel="email" data-mail-tone={mailPalette[item.accountId]} data-unread={item.unread}><button type="button" className={styles.contact} aria-current={chosen?"true":undefined} onClick={()=>{preserveQueuePosition();openMail(item);}}><span className={styles.inboxAvatar} data-channel="email"><ContactAvatar name={item.sender} stableKey={item.sender}/><i aria-hidden="true"><Mail size={10}/></i></span><span className={styles.contactBody}><span className={styles.inboxCardHeader}><strong>{item.sender}</strong>{item.date&&<time dateTime={item.date}>{inboxStamp(item.date)}</time>}</span><span className={styles.mailSubject}>{item.subject}</span><span className={styles.cardMeta}><small className={styles.channelBadge} data-channel="email" title={item.address}>{item.address.split("@")[0]}@ · E-mail</small>{item.unread&&<small className={styles.unreadMarker}>Não lido</small>}</span></span></button></div></Fragment>;
          }
          const item=entry.chat;
          const priority = chatQueuePriority(item, queueClock);
          const match = searchMatches.hits.get(item.phone);
          const previewMessage = match || item.messages.at(-1);
          const previewText = previewMessage?.text || "";
          const previewMedia = previewMessage?.mediaKind;
          const preview = previewMedia && /^Mensagem sem texto\. Consulte o anexo no WhatsApp\.$/i.test(previewText) ? `Anexo: ${previewMedia}` : (match?.text && messagePreview(match.text, search)) || previewText || "Sem mensagens";
          const level=chatServiceLevel(item,queueClock,serviceLevelSettings,queue.settings.businessHours);
          const slaLabel=serviceLevelLabel(level);
          return <Fragment key={item.phone}><div className={styles.queueCard} data-unread={chatUnread(item)} data-tone={attendanceTone(priority, item.stage, item.assignee)}><button type="button" className={`${styles.contact} ${!webmailOpen && selected === item.phone ? styles.selected : ""}`} aria-current={!webmailOpen&&selected===item.phone?"true":undefined} onClick={() => { setWebmailOpen(false);openQueueResult(item); setTab("Atendimentos"); }}><span className={styles.inboxAvatar} data-channel="whatsapp"><ContactAvatar name={displayChatContactName(item)} stableKey={item.phone}/><i aria-hidden="true"><MessageSquare size={10}/></i></span><span className={styles.contactBody}><span className={styles.inboxCardHeader}><strong data-proar-client-name="" title={item.directoryCustomerName?"Nome localizado no cadastro pelo telefone":undefined}>{displayChatContactName(item)}</strong>{item.updatedAt&&<time dateTime={item.updatedAt}>{inboxStamp(item.updatedAt)}</time>}</span><span className={styles.previewLine}>{previewMedia&&preview!==`Anexo: ${previewMedia}`?<small className={styles.mediaKind}>{previewMedia}: </small>:null}{preview}</span><span className={styles.srOnly}>WhatsApp</span><span className={styles.queueBadges}>{supervisorOnly&&supervisorAges.has(item.phone)&&<small className={styles.waitingBadge}>Sem resposta ao cliente • espera corrida {chatWaitingLabel(supervisorAges.get(item.phone)!)}</small>}{slaLabel?<small className={level.state==="estourado"?styles.urgentBadge:styles.waitingBadge} data-sla={level.state} title={serviceLevelDetail(level)}>{slaLabel}</small>:null}{level.state==="não calculado"&&<small className={styles.waitingBadge}>{serviceLevelWallLabel(level)}</small>}{level.elapsedMinutes!==null&&level.elapsedMinutes>30&&level.state!=="sem pendência"&&<small className={styles.urgentBadge}>Mais de 30 min úteis sem resposta</small>}{<>{priority.urgent ? <small className={styles.urgentBadge}>Atenção • risco elétrico relatado</small> : priority.handoff ? <small className={styles.waitingBadge}>A equipe precisa continuar</small> : priority.followUp ? <small className={styles.waitingBadge}>Cliente pediu retorno</small> : priority.waiting&&!slaLabel&&!item.optOut ? <small className={styles.waitingBadge}>Aguardando resposta humana • {priority.waitingMinutes < 60 ? `${priority.waitingMinutes} min` : `${Math.floor(priority.waitingMinutes / 60)} h`}</small> : null}{item.optOut&&<small className={styles.inboxStatus}>Contato bloqueado para envio</small>}{priority.deliveryIssue && <small className={priority.deliveryIssue==="failed"?styles.urgentBadge:styles.waitingBadge}>{priority.deliveryIssue === "failed" ? "Falha no último envio" : "Envio sem confirmação"} • confira antes de reenviar</small>}</>}<InboxOperationalBadge step={chatOperationalStep(item,queueClock)}/>{item.pinnedAt&&<small className={styles.inboxStatus}>📌 Fixada</small>}{chatUnread(item)&&<small className={styles.unreadMarker}>Não lida</small>}{hasLegacyWhatsAppHistory(item)&&<small className={styles.originReview} title="Mensagens antigas sem comprovação do número de origem; o histórico não foi reatribuído.">Conferir origem</small>}<small className={styles.inboxStatus} data-status-tone={item.stage==="Concluído"?"success":item.stage==="Orçamento"||item.stage==="Aguardando cliente"?"warning":item.stage==="Em atendimento"?"info":"neutral"}>Setor: {item.sector} · {item.stage}</small>{item.followUpTask?.status==="Pendente"&&<small className={overdueReturn(item,queueClock) ? styles.urgentBadge : styles.waitingBadge}>{overdueReturn(item,queueClock) ? "Retorno vencido" : "Retorno até"} • {stamp(item.followUpTask.dueAt)}</small>}</span></span></button>{answerButton(item,styles.queueDismiss,true)}{canCompleteRow(item)&&<InboxRowComplete key={companyId+":"+selected+":"+item.phone+":"+item.revision+":"+isChatAttended(item)} name={displayChatContactName(item)} attended={isChatAttended(item)} busy={rowCompleting===item.phone} disabled={Boolean(busy||dismissBusy||rowCompleting)} onClick={()=>void completeQueueRow(item)}/>}</div></Fragment>;
        })}
        {inboxChannel!=="whatsapp"&&mailInbox.connected>0&&<button type="button" onClick={()=>openBox(true)}>Abrir caixa de e-mail completa</button>}
        {inboxChannel!=="email"&&queue.hasMore && <button disabled={busy} onClick={() => void loadQueue(queue.nextOffset)}>Carregar mais atendimentos</button>}
      </div></aside>
      <section className={styles.conversation} aria-label="Conversa">{!chat ? <div className={styles.chatEmpty}><div className={styles.heroArtwork} aria-hidden="true"><svg viewBox="0 0 280 158" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="deskHalo"><stop stopColor="#0e7e95" stopOpacity=".55"/><stop offset="1" stopColor="#0e7e95" stopOpacity="0"/></radialGradient><linearGradient id="deskScreen" x1="82" y1="32" x2="198" y2="121" gradientUnits="userSpaceOnUse"><stop stopColor="#114b62"/><stop offset="1" stopColor="#041725"/></linearGradient><linearGradient id="deskBubble" x1="150" y1="13" x2="215" y2="66" gradientUnits="userSpaceOnUse"><stop stopColor="#65f6ff"/><stop offset=".5" stopColor="#13bfd4"/><stop offset="1" stopColor="#08728f"/></linearGradient><linearGradient id="deskBase" x1="0" y1="117" x2="0" y2="139" gradientUnits="userSpaceOnUse"><stop stopColor="#d6f4ff"/><stop offset="1" stopColor="#357b9d"/></linearGradient></defs><ellipse cx="143" cy="81" rx="128" ry="77" fill="url(#deskHalo)"/><ellipse cx="141" cy="137" rx="116" ry="8" fill="#00d9f4" opacity=".19"/><rect x="84" y="36" width="116" height="84" rx="9" fill="#092437" stroke="#a4eafa" strokeWidth="2"/><rect x="91" y="43" width="102" height="68" rx="4" fill="url(#deskScreen)" stroke="#1b708c"/><rect x="126" y="59" width="34" height="34" rx="9" fill="#16647e"/><text x="143" y="82" textAnchor="middle" fontSize="25" fontWeight="800" fill="#e1fcff">P</text><path d="M84 120h116l18 11c1 4-3 7-8 7H74c-7 0-10-4-8-7l18-11Z" fill="url(#deskBase)" stroke="#9ce5f6"/><path d="M125 122h35l5 5h-45l5-5Z" fill="#17506a"/><path d="M157 18c0-6 5-10 11-10h48c8 0 12 5 12 11v30c0 8-5 12-12 12h-29l-17 13 2-13h-4c-7 0-11-5-11-12V18Z" fill="url(#deskBubble)" stroke="#94fbff" strokeWidth="2"/><circle cx="178" cy="34" r="4" fill="#d9fcff"/><circle cx="193" cy="34" r="4" fill="#d9fcff"/><circle cx="208" cy="34" r="4" fill="#d9fcff"/><path d="m237 17 9-9m-6 25 13-1m-20-23 4-9" stroke="#32e8f2" strokeWidth="3" strokeLinecap="round"/><path d="M49 110c0-17-13-28-17-36-2 16 3 29 17 36Zm2-4c12-8 16-22 12-34-12 9-15 20-12 34Zm0-8c-4-15 2-29 8-34 1 15-2 25-8 34Z" fill="#1ac1c8" stroke="#63e0db" strokeWidth="1"/><path d="M35 110h31l-5 25H40l-5-25Z" fill="#1686a4" stroke="#61c7e2"/><ellipse cx="50" cy="110" rx="15" ry="3" fill="#0a4a60"/></svg></div><span className={styles.eyebrow}>CENTRAL DE TRABALHO</span><h2>{selected?"Abrindo atendimento…":"Sua fila, em um só lugar"}</h2><p>{selected?"Aguarde o carregamento. Se houver falha, confira o aviso acima e selecione novamente a conversa.":"Selecione uma conversa para responder, consultar o cliente ou programar o próximo serviço."}</p>{!selected&&<><InboxLoadedSummary className={styles.queueSummary} waiting={queueSummary.waiting} unassigned={queueSummary.unassigned} unassignedWaiting={unassignedWaiting} today={queueSummary.today} unread={activeQueueItems.filter(chatUnread).length} partial={queue.hasMore}/><section className={styles.nextActionsPanel} aria-label="Próximas ações"><h3><Zap size={18} aria-hidden="true"/> Próximas ações</h3><p>Escolha um atalho para continuar seu trabalho.</p><div className={styles.landingActions}>{queue.actor.admin&&<button type="button" className={styles.primaryCta} disabled={distributionBusy} onClick={()=>void distributeQueue()} title="Entrega as conversas sem responsável ao atendente do setor com menos conversas abertas"><Zap size={16} aria-hidden="true"/> {distributionBusy?"Distribuindo…":"Distribuir fila"} <ChevronRight size={16} aria-hidden="true"/></button>}{queueSummary.unassigned>0&&<button type="button" className={styles.secondaryCta} onClick={()=>showOverviewQueue("unassigned")}><UsersRound size={16} aria-hidden="true"/> Ver {queueSummary.unassigned} sem responsável</button>}{queue.actor.admin&&loadedSlaBreaches>0&&<button type="button" className={styles.primaryCta} onClick={()=>{showOverviewQueue("sla");}}>Ver {loadedSlaBreaches} fora do prazo <ChevronRight size={16} aria-hidden="true"/></button>}{nextChat?<button type="button" className={styles.primaryCta} onClick={()=>selectConversation(nextChat.chat.phone)}><MessageSquare size={16} aria-hidden="true"/> Responder próxima <ChevronRight size={16} aria-hidden="true"/></button>:<button type="button" className={styles.primaryCta} onClick={()=>{focusQueueSearch();}}>Buscar conversa <Search size={16} aria-hidden="true"/></button>}{queue.actor.admin&&!queue.items.length?<button type="button" className={styles.secondaryCta} onClick={()=>setTab("Conexão")}>Configurar WhatsApp</button>:<button type="button" className={styles.secondaryCta} onClick={()=>setTab("CRM")}><UsersRound size={16} aria-hidden="true"/> Ver CRM</button>}<button type="button" className={styles.secondaryCta} onClick={()=>setTab("Ações no sistema")}><CalendarDays size={16} aria-hidden="true"/> Cadastro e agenda</button></div></section></>}</div> : <>
        <header className={styles.chatHeader}><div className={styles.chatIdentity}><button type="button" className={styles.mobileChatBack} aria-label="Voltar à lista" onClick={()=>setMobilePane("fila")}><ArrowLeft size={20} aria-hidden="true"/></button><ContactAvatar name={displayChatContactName(chat)} stableKey={chat.phone}/><div><h2 data-proar-client-name="">{displayChatContactName(chat)}</h2>{chat.directoryCustomerName&&<small title="Nome interno; titular ainda precisa ser confirmado">Cadastro localizado pelo telefone</small>}<p className={styles.chatIdentityMeta}><span className={styles.channelBadge} data-channel="whatsapp"><MessageSquare size={13} aria-hidden="true"/> {principalLabel?principalLabel+" · ":""}{formatWhatsAppNumber(principalNumber)}</span><span>+{chat.phone}</span><span>{chat.assignee || "Sem responsável"}</span></p><div className={styles.chatStatusPills}>{isChatAttended(chat)&&<small>Atendido</small>}{chat.botPaused&&<small><Bot size={12} aria-hidden="true"/> Assistente pausado</small>}{selectedPriority?.waiting&&<small><Clock3 size={12} aria-hidden="true"/> Aguardando resposta</small>}</div></div></div><div className={styles.chatHeaderActions}><button type="button" data-inbox-attended-action aria-label={isChatAttended(chat)?"Reabrir atendimento":"Marcar como atendido"} disabled={busy||!canWrite||(!queue.actor.admin&&!!chat.assignee&&chat.assignee!==queue.actor.username)} onClick={()=>void command(isChatAttended(chat)?"reopenAttended":"markAttended",{inboundId:latestChatInbound(chat)?.id||""})}>{isChatAttended(chat)?<ArrowLeft size={19} aria-hidden="true"/>:<Check size={19} aria-hidden="true"/>}<span>{isChatAttended(chat)?"Reabrir":"Marcar como atendido"}</span></button><button className={styles.claimAction} disabled={busy || !canWrite} onClick={() => void command("claim")} aria-label="Assumir atendimento"><UserRound size={15} aria-hidden="true"/> Assumir</button><button className={styles.contextShortcut} type="button" aria-expanded={assistantOpen} aria-controls="proar-chat-context" aria-label="Ficha do cliente" onClick={()=>{if(window.matchMedia("(max-width:700px)").matches){setAssistantOpen(true);setMobilePane("ficha");}else setAssistantOpen(value=>!value);}}><PanelRight size={19} aria-hidden="true"/><span>Ficha</span></button></div></header>
        {hasLegacyWhatsAppHistory(chat)&&<><p className={styles.warning}>Histórico antigo sem origem confirmada. Confira o número antes de enviar; os registros foram preservados.</p>{queue.actor.admin&&<LegacyGroupAudit key={companyId+":"+chat.phone} companyId={companyId} phone={chat.phone} channel="principal"/>}</>}{chat.optOut && <p className={styles.warning}>O cliente pediu a interrupção das mensagens. O envio está bloqueado.</p>}
        <details key={chat.phone} className={styles.threadTools}><summary aria-label="Mais ações" title="Mais ações"><EllipsisVertical size={20} aria-hidden="true"/><span>Mais ações{searchingThread ? " · Busca ativa" : ""}</span></summary><WhatsAppHistory key={companyId+":"+chat.phone} companyId={companyId} phone={chat.phone} channel="principal"/>
        <div className={styles.actions}><button type="button" className={styles.mobileClaim} disabled={busy||!canWrite} onClick={()=>void command("claim")}><UserRoundCheck size={16}/> Assumir atendimento</button><a className={styles.mobileDirectWhatsApp} href={`https://wa.me/${chat.phone}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>{answerButton(chat)}<button type="button" disabled={busy||!canWrite} onClick={()=>void command(chat.pinnedAt?"unpinChat":"pinChat")}>{chat.pinnedAt?"Desafixar":"📌 Fixar conversa"}</button><button type="button" disabled={busy||!canWrite} onClick={()=>void command(chatUnread(chat)?"readChat":"unreadChat",{inboundId:latestChatInbound(chat)?.id})}>{chatUnread(chat)?"Marcar lida":"Marcar não lida"}</button><small>Leitura interna não encerra o atendimento. Use “Marcar como atendido” para retirar da fila; “Marcar como respondida” registra a resposta humana.</small><button type="button" onClick={() => setTab("Ações no sistema")}>Cadastro e agendamento</button><select aria-label="Etapa do atendimento" disabled={busy || !canWrite} value={chat.stage} onChange={event => void command("stage", { stage: event.target.value })}>{chatStages.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Transferir para setor" disabled={busy || !canWrite} value="" onChange={event => { if (event.target.value) void command("transfer", { sector: event.target.value }); }}><option value="">Transferir para…</option>{chatSectors.filter(item => item !== chat.sector).map(item => <option key={item}>{item}</option>)}</select></div>
        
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
          <details><summary>Filtrar por data ou anexo</summary>
            <label>De <input type="date" value={messageFilters.from} onChange={event=>{setMessageFilters({...messageFilters,from:event.target.value});setTargetKey("");}}/></label>
            <label>Até <input type="date" value={messageFilters.to} onChange={event=>{setMessageFilters({...messageFilters,to:event.target.value});setTargetKey("");}}/></label>
            <label>Tipo <select value={messageFilters.media} onChange={event=>{setMessageFilters({...messageFilters,media:event.target.value});setTargetKey("");}}><option value="">Todos</option><option value="foto">Foto</option><option value="áudio">Áudio</option><option value="vídeo">Vídeo</option><option value="documento">Documento</option></select></label>
            <button type="button" onClick={()=>{setMessageFilters({from:"",to:"",media:""});setTargetKey("");}}>Limpar filtros</button>
          </details>
          {invalidDates && <p role="alert">A data inicial deve vir antes da final ou ser igual a ela.</p>}
          {searchingThread && !invalidDates && <div><span role="status">{activeKey ? (hitIndex+1)+" de "+hitKeys.length+" mensagens" : "Nenhuma mensagem encontrada"}</span>{" "}
            <button type="button" disabled={hitIndex<=0} onClick={()=>{setLinkedMessage("");setTargetKey(hitKeys[hitIndex-1]);}}>Anterior</button>{" "}
            <button type="button" disabled={!activeKey || hitIndex>=hitKeys.length-1} onClick={()=>{setLinkedMessage("");setTargetKey(hitKeys[hitIndex+1]);}}>Próxima</button></div>}
        </div>
        </details>
        {linkedMessage && !linkedMessageFound && <p role="status">A mensagem do link não está no histórico disponível desta conversa.</p>}
        {linkStatus && <p role="status">{linkStatus}</p>}
        <div className={styles.messages} aria-label="Histórico da conversa">{timeline.map((entry, index) => {
          const day=threadDate(entry.at,threadDay);
          const previousDay=index>0?threadDate(timeline[index-1].at,threadDay):"";
          if(entry.kind==="mail") {
            const mail=entry.item,key=timelineMailKey(mail);
            return <Fragment key={"mail:"+key}>{day&&day!==previousDay&&<div className={styles.threadDay}><time dateTime={entry.at}>{day}</time></div>}
              <article className={styles.timelineMailCard} data-mail-tone={mailPalette[mail.accountId]} aria-label={mail.folder==="sent"?"E-mail enviado":"E-mail recebido"}><small><Mail size={14} aria-hidden="true"/> {mail.folder==="sent"?"E-mail enviado":"E-mail recebido"} · {stamp(entry.at)}</small><strong>{mail.subject}</strong><span>{mail.sender} · {mail.address}</span>{mail.folder!=="sent"&&<button type="button" onClick={()=>setEmailPanel({scope:timelineScope,open:true,messageKey:key})}>Responder e-mail</button>}</article>
            </Fragment>;
          }
          const item=entry.item;
          const quoted = item.replyToId ? quotedMessages.get(item.replyToId) : undefined;
          return <Fragment key={`${item.direction}-${item.id}`}>{day&&day!==previousDay&&<div className={styles.threadDay}><time dateTime={item.at}>{day}</time></div>}<article id={"proar-chat-msg-"+item.direction+"-"+item.id} data-message-kind={messageVisualKind(item)} aria-current={scrollMessageKey === item.direction+"-"+item.id ? "true" : undefined} className={item.direction === "in" ? styles.incoming : item.direction === "out" ? styles.outgoing : item.direction === "note" ? styles.note : styles.event}><small className={styles.messageOrigin}><span>{messageVisualLabel(item)}</span>{item.direction==="in"?chat.name:item.actor&&item.actor!=="local-assistant"?item.actor:null}</small>
          {quoted && quoted !== item && <blockquote>
            <b>{quoted.direction === "in" ? chat.name : quoted.actor || "Equipe"}</b>
            <p>{quoted.text || (quoted.mediaKind ? "Anexo: "+quoted.mediaKind : "Mensagem")}</p>
            <button type="button" onClick={()=>{
              const key = quoted.direction+"-"+quoted.id;
              setLinkedMessage(key);
              scrollToMessageInHistory(key);
            }}>Ir à mensagem citada</button>
          </blockquote>}
          {item.replyToId && !quoted && <small>Mensagem citada fora do histórico disponível</small>}
          {!(item.mediaKind==="áudio"&&item.text==="Mensagem sem texto. Consulte o anexo no WhatsApp.")&&<p>{(() => {
          const ranges = threadHits.get(item.direction+"-"+item.id);
          if (!ranges?.length) return item.text;
          return <>{ranges.map(([start,end], index) => <span key={start}>{item.text.slice(index ? ranges[index-1][1] : 0, start)}<mark>{item.text.slice(start,end)}</mark></span>)}{item.text.slice(ranges[ranges.length-1][1])}</>;
        })()}</p>}{(item.direction==="in"||item.direction==="out")&&!item.origin?.accountNumber&&<small>Origem histórica não confirmada</small>}<WhatsAppAttachment key={companyId+":"+chat.phone+":"+item.direction+":"+item.id} companyId={companyId} phone={chat.phone} channel="principal" message={item}/>{queue.actor.admin && companyId==="polartech-principal" && settings?.botTestPhone===chat.phone && item.direction==="in" && item.pilotTurn && (item.mediaKind==="foto"||item.mediaKind==="áudio") && Date.parse(item.at)>Date.parse("2026-11-25T23:33:00Z") && queueClock<Date.parse("2026-11-26T23:33:00Z") && queueClock-Date.parse(item.at)<7200000 && !chat.mediaTrial?.[item.mediaKind] && <div>{mediaSelection?.id===item.id&&mediaSelection.phone===chat.phone ? <><p>Confirme apenas se este é o arquivo autorizado para o teste, sem dados de clientes. O arquivo será enviado à OpenAI e o resultado aparece só nesta tela.</p><button type="button" disabled={busy} onClick={()=>void runMediaTrial(item.id,chat.phone)}>Confirmar arquivo de teste</button><button type="button" disabled={busy} onClick={()=>setMediaSelection(null)}>Voltar</button></> : <button type="button" disabled={busy} onClick={()=>setMediaSelection({id:item.id,phone:chat.phone})}>{item.mediaKind==="foto"?"Testar foto com OpenAI":"Testar áudio com OpenAI"}</button>}</div>}{mediaResult?.id===item.id&&mediaResult.phone===chat.phone&&<p role="status">Resultado para revisão: {mediaResult.text}</p>}<time dateTime={item.at} title={stamp(item.at)}>{threadDate(item.at,threadTime)}{item.direction==="in"?" • Recebida":item.direction==="out"?<MessageDeliveryIndicator status={item.status} delivery={item.deliveryStatus}/>:null}</time><WhatsAppMessageActions key={companyId+":"+chat.phone+":"+item.direction+":"+item.id} message={item} quickActions={<> {(item.direction==="in"||item.direction==="out")&&!item.hiddenLocally&&item.remoteAction?.action!=="deleteEveryone"&&!item.mediaKind&&item.text!=="Mensagem sem texto. Consulte o anexo no WhatsApp."&&canWrite&&(!item.status||item.status==="accepted")&&<button type="button" onClick={()=>{setNote(false);setReplyQuote({phone:chat.phone,id:item.id,direction:item.direction as "in"|"out",text:item.text});}}>Responder citando</button>}<button type="button" onClick={()=>void copyMessageLink(chat.phone,item.direction+"-"+item.id)}>Copiar link interno</button> </>} companyId={companyId} phone={chat.phone} channel="principal" canManage={canWrite} forwardTargets={queue.items.filter(c=>c.phone!==chat.phone&&!c.optOut&&(queue.actor.admin||queue.actor.writeSectors.includes(c.sector)&&(!c.assignee||c.assignee===queue.actor.username))).map(c=>({phone:c.phone,name:c.name}))} onForward={(target,content)=>{selectConversation(target);setNote(false);updateDraft(target,false,previous=>previous.trim()?previous+"\n\n"+content:content);setFeedback("Encaminhamento preparado. Confira o destinatário e envie quando estiver pronto.");}} onChanged={()=>{void loadChat(chat.phone).catch(()=>{});void loadQueue().catch(()=>{});}}/></article></Fragment>;
        })}</div>
        
        <div className={styles.timelineChannelSwitch} role="group" aria-label="Canal de resposta">
          <button type="button" aria-pressed={!emailPanelOpen} onClick={()=>setEmailPanel(value=>({...value,scope:timelineScope,open:false}))}><MessageSquare size={14} aria-hidden="true"/> WhatsApp</button>
          <button type="button" aria-pressed={emailPanelOpen} aria-controls="proar-email-reply" onClick={()=>setEmailPanel(value=>({...value,scope:timelineScope,open:true}))}><Mail size={14} aria-hidden="true"/> E-mail</button>
        </div>
        <div id="proar-email-reply" className={styles.timelineEmailPane} hidden={!emailPanelOpen}>
          {timelineMail.scope===timelineScope&&timelineMail.status==="partial"&&<small>Histórico parcial: algumas caixas ou mensagens ficaram fora do limite da consulta.</small>}
          <TimelineEmailCompose key={timelineScope+(selectedMail?timelineMailKey(selectedMail):"")} companyId={companyId} phone={chat.phone} channel="principal" accountNumber={principalNumber} eventId={timelineEventId} active={emailPanelOpen} item={selectedMail} canWrite={canWrite&&!chat.optOut} onOpen={openMail}/>
        </div>
        <div hidden={emailPanelOpen} className={`${styles.composer} ${note?styles.composerNote:""}`}><div className={styles.actions}><button type="button" data-compose-mode="message" aria-label="Mensagem ao cliente" aria-pressed={!note} onClick={() => setNote(false)}><MessageSquare size={14}/><span>Mensagem ao cliente</span></button><button type="button" data-compose-mode="note" aria-label="Nota interna" aria-pressed={note} onClick={() => setNote(true)}><StickyNote size={14}/><span>Nota interna</span></button></div><label className={styles.srOnly} htmlFor="chat-message">{note ? "Nota interna" : "Mensagem ao cliente"}</label>{!note&&replyQuote?.phone===chat.phone&&<blockquote><small>Respondendo a uma mensagem</small><p>{replyQuote.text.slice(0,220)}</p><button type="button" onClick={()=>setReplyQuote(null)}>Cancelar citação</button></blockquote>}<textarea id="chat-message" onKeyDown={event=>{if(event.key==="Tab"&&!note){const reply=quickReplies.find(item=>item.shortcut===text.trim().toLowerCase());if(reply){event.preventDefault();setText(fillQuickReply(reply.text,quickReplyContext));}}}} value={text} maxLength={3000} onChange={event => setText(event.target.value)} placeholder={note ? "Observação visível somente para a equipe" : "Escreva uma mensagem…"}/>{!note&&<div className={styles.composeUtility} role="group" aria-label="Ferramentas da mensagem">{!note && <details className={styles.replyTools}><summary><Zap size={14} aria-hidden="true"/> Respostas rápidas</summary><div className={styles.quickReplies} role="group" aria-label="Respostas rápidas"><input type="search" aria-label="Buscar respostas rápidas" placeholder="Buscar respostas rápidas" value={quickReplyQuery} onChange={event=>setQuickReplyQuery(event.target.value)}/>{visibleQuickReplies.length === 0 && <small role="status">Nenhuma resposta encontrada.</small>}{visibleQuickReplies.map(reply=><button key={reply.shortcut} title={reply.text} disabled={!canWrite||busy||chat.optOut} onClick={()=>setText(previous=>{const filled=fillQuickReply(reply.text,quickReplyContext);const trimmed=previous.trim();return trimmed.toLowerCase()===reply.shortcut?filled:trimmed?`${previous}\n\n${filled}`:filled;})}>{reply.shortcut}</button>)}</div></details>}{!note&&<ChatReplyAssistant key={`reply:${companyId}:${chat.phone}`} phone={chat.phone} companyId={companyId} draft={text} disabled={!canWrite||busy||chat.optOut} canRemember={queue.actor.admin} onApply={setText} onOpenSettings={()=>setTab("Assistente local")}/>}{!note&&canWrite&&!chat.optOut&&<div className={styles.composerTools}><MediaUpload key={`media:${companyId}:${chat.phone}`} phone={chat.phone} companyId={companyId} channel="principal" accountNumber={principalNumber} legacy={hasLegacyWhatsAppHistory(chat)} disabled={busy||!principalNumber} onSent={()=>{void loadChat(chat.phone).catch(()=>{});void loadQueue().catch(()=>{});}}/><WhatsAppShareDraft key={companyId+":"+chat.phone} disabled={busy||text.trim().length>2600} onDraft={value=>setText(previous=>previous.trim()?previous+"\n\n"+value:value)}/></div>}</div>}<div className={styles.sendBar}>{!note&&<a className={styles.attachmentLink} href={`https://wa.me/${chat.phone}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}<small>{text.trim()&&"Rascunho guardado nesta sessão · "}{note ? "NOTA INTERNA • Não será enviada ao WhatsApp" : `De ${formatWhatsAppNumber(principalNumber)} · Para +${chat.phone} · ${queue.actor.displayName}`}</small>{!note&&unfilledFields.length>0&&<small role="status">Complete antes de enviar: {unfilledFields.map(field=>`{{${field}}}`).join(", ")}</small>}<button aria-label={note?"Salvar nota":"Enviar resposta"} disabled={busy || !canWrite || !text.trim() || (!note && (chat.optOut || unfilledFields.length>0))} onClick={() => void command(note ? "note" : "send", { text })}>{note ? <StickyNote size={15}/> : <Send size={15}/>} <span>{busy ? "Salvando…" : note ? "Salvar nota" : "Enviar resposta"}</span></button></div></div>
      </>}</section>
      <aside id="proar-chat-context" className={`${styles.assistant} ${!assistantOpen?styles.assistantCollapsed:""}`} aria-label="Contexto do atendimento"><div className={styles.assistantTitle}><button type="button" className={styles.assistantToggle} aria-label={assistantOpen?"Recolher painel lateral":"Expandir painel lateral"} aria-expanded={assistantOpen} onClick={()=>setAssistantOpen(value=>!value)}><PanelRight size={19}/></button><div><h2>Ficha do cliente</h2></div></div>{chat&&assistantOpen&&<section className={styles.clientSnapshot} aria-label="Resumo do cliente">
        <div className={styles.chatIdentity}><ContactAvatar name={displayChatContactName(chat)} stableKey={chat.phone}/><div><strong data-proar-client-name="">{displayChatContactName(chat)}</strong><small>{chat.intake?.service || chat.sector}{chat.intake?.city ? ` · ${chat.intake.city}` : ""}</small></div></div><InboundCustomerBadge chat={chat} companyId={companyId} channel="principal" accountNumber={principalNumber||undefined}/>
        <button type="button" className={styles.respondToClient} disabled={!canWrite||chat.optOut} onClick={()=>{setEmailPanel(value=>({...value,scope:timelineScope,open:false}));setNote(false);setMobilePane("conversa");requestAnimationFrame(()=>document.getElementById("chat-message")?.focus());}}><MessageSquare size={15} aria-hidden="true"/> Responder cliente</button>
        <div className={styles.clientErpLinks} aria-label="Ações no ERP"><h3>Ações no ERP</h3>{canWrite&&principalNumber&&!principalAccount?.conflict&&<ConversationQuoteAction key={JSON.stringify([companyId,principalNumber,chat.phone])} companyId={companyId} channel="principal" accountNumber={principalNumber} phone={chat.phone}/>}
          <button type="button" onClick={()=>setTab("Ações no sistema")}><CalendarDays size={16} aria-hidden="true"/> Agenda e cadastro</button>
          <button type="button" onClick={()=>{setDetailView("Detalhes");setContextTab("OS e agenda");}}><Search size={16} aria-hidden="true"/> Consultar OS</button>
          <Link href="/?tab=orcamento" target="_blank" rel="noopener noreferrer" aria-label="Abrir orçamentos em nova aba"><Tag size={16} aria-hidden="true"/> Orçamentos <ChevronRight size={14} aria-hidden="true"/></Link>
        </div>
      </section>}<nav className={styles.detailTabs} aria-label="Painel de contexto">{([{label:"Detalhes",icon:Info},{label:"Histórico",icon:History},{label:"Anotações",icon:StickyNote}] as const).map(({label,icon:Icon})=><button key={label} type="button" aria-pressed={detailView===label} onClick={()=>setDetailView(label)}><Icon size={15} aria-hidden="true"/>{label}</button>)}</nav><div hidden={detailView!=="Detalhes"} className={styles.detailContent}><nav className={styles.contextTabs} hidden={!chat} aria-label="Informações do atendimento">{(["Cliente","OS e agenda","Assistente","Tarefa"] as const).map(item=><button key={item} aria-pressed={contextTab===item} onClick={()=>setContextTab(item)}>{item==="Cliente"?<UserRound size={14} aria-hidden="true"/>:item==="OS e agenda"?<CalendarDays size={14} aria-hidden="true"/>:item==="Assistente"?<Bot size={14} aria-hidden="true"/>:<Bell size={14} aria-hidden="true"/>}{item}</button>)}</nav>{chat?<><details className={styles.clientMore}><summary>Informações da conversa</summary><dl className={styles.selectedDetails}>{([{icon:UserRound,label:"Cliente",value:displayChatContactName(chat)},{icon:MessageSquare,label:"Contato",value:`+${chat.phone}`},{icon:Tag,label:"Tags",value:chat.tags?.join(", ")||"Sem tags"},{icon:Bell,label:"Lembretes",value:chat.followUpTask?.status==="Pendente"?chat.followUpTask.note:"Nenhum retorno pendente"},{icon:UsersRound,label:"Responsável",value:chat.assignee||"Não atribuído"},{icon:Flag,label:"Status",value:chat.stage}]).map(({icon:Icon,label,value})=><div key={label}><dt><Icon size={16} aria-hidden="true"/>{label}</dt><dd>{value}</dd></div>)}</dl></details><div className={styles.contextQuick}><button type="button" disabled={!canWrite||busy} onClick={()=>{setContextTab("Tarefa")}}><Bell size={17} aria-hidden="true"/> Lembrete</button>{answerButton(chat)}<button type="button" disabled={!canWrite||busy} onClick={()=>{setContextTab("Cliente");setMobilePane("conversa");document.querySelector<HTMLDetailsElement>("."+styles.threadTools)?.setAttribute("open","");}}><ArrowRightLeft size={17} aria-hidden="true"/> Transferir</button></div><section hidden={contextTab!=="Cliente"} className={styles.contextPanel} aria-label="Cliente do atendimento"><ChatdeskCustomerContext key={`${companyId}:${chat.phone}`} companyId={companyId} phone={chat.phone} onAction={()=>setTab("Ações no sistema")} linkedOrderId={chat.orderId||""} onLinkOrder={canWrite?id=>void command("linkOrder",{orderId:id}):undefined} onLinkedOrder={order=>setLinkedOrder(order?{phone:chat.phone,order}:null)} linkBusy={busy}/></section><section hidden={contextTab!=="OS e agenda"} className={styles.contextPanel} aria-label="OS e agenda do atendimento"><h3>Serviços e agendamento</h3><button onClick={()=>setTab("Ações no sistema")}>Consultar, cadastrar ou agendar</button><details><summary>Rascunho da solicitação de OS</summary><p>{draft?.client} • +{draft?.phone}</p><pre>{draft?.symptoms}</pre><p>{draft?.notes}</p></details><label>Vincular OS existente<input value={orderId} maxLength={80} onChange={event => setOrderId(event.target.value)} placeholder="Número da OS"/></label><button disabled={busy || !canWrite || !orderId.trim()} onClick={() => void command("linkOrder", { orderId })}>Vincular OS</button>{chat.orderId && (linkedOrder?.phone===chat.phone&&linkedOrder.order.id===chat.orderId ? <article className={styles.linkedOrderCard} data-late={linkedOrder.order.late?"true":undefined}><strong>OS vinculada: {chat.orderId}{linkedOrder.order.late?" • atrasada":""}</strong><small>{[linkedOrder.order.service,linkedOrder.order.status,[linkedOrder.order.date?.split("-").reverse().join("/"),linkedOrder.order.time].filter(Boolean).join(" "),linkedOrder.order.tech].filter(Boolean).join(" • ")}</small></article> : <p>OS vinculada: <b>{chat.orderId}</b></p>)}</section><section hidden={contextTab!=="Assistente"} className={styles.contextPanel} aria-label="Assistente do atendimento"><span className={styles.badge}>PROAR IA</span><AttendanceSupervision key={JSON.stringify([companyId,principalNumber,chat.phone])} chat={chat} companyId={companyId} accountNumber={principalNumber||undefined} channel="principal" admin={Boolean(queue?.actor.admin)} onChanged={()=>{void loadChat(chat.phone);void loadQueue();}}/>{routingReview&&routingReview.kind!=="none"&&<section className={styles.routingReview} aria-label="Triagem contextual"><strong>{routingReview.kind==="urgent"?"Prioridade técnica":routingReview.kind==="complaint"?"Reclamação prioritária":routingReview.kind==="blocked"?"Consentimento bloqueado":routingReview.kind==="mixed"?"Revisar assuntos":routingReview.kind==="context"?"Contexto recente":"Setor sugerido"}{routingReview.sector?" · "+routingReview.sector:""}</strong><p>{routingReview.reason}</p>{routingReview.kind==="suggested"&&routingReview.sector!==chat.sector&&canWrite&&<button type="button" onClick={()=>{setMobilePane("conversa");document.querySelector<HTMLDetailsElement>("."+styles.threadTools)?.setAttribute("open","");}}>Revisar encaminhamento</button>}<small>Nenhuma transferência é realizada automaticamente.</small></section>}<AttendanceCopilot key={JSON.stringify([companyId,principalNumber,chat.phone])} chat={chat} companyId={companyId} channel="principal" accountNumber={principalNumber} onActions={()=>setTab("Ações no sistema")} canDraft={canWrite&&!busy&&!chat.optOut&&(!chat.assignee||queue.actor.admin||chat.assignee===queue.actor.username)} onDraft={value=>{setNote(false);updateDraft(chat.phone,false,previous=>previous.trim()?previous+"\n\n"+value:value);setMobilePane("conversa");}}/><p>Revise a sugestão e confirme o cliente e o número antes de enviar.</p>{queue.actor.admin&&settings&&settings.companyId===companyId&&<ConversationLearning key={JSON.stringify([companyId,principalNumber,chat.phone])} chat={chat} accountNumber={principalNumber||""} entries={settings.profile?.learnedFaqs||[]} onDraft={learnedFaqs=>{setSettings(previous=>previous&&previous.companyId===companyId?{...previous,profile:{...(previous.profile||defaultChatCompanyProfile()),learnedFaqs}}:previous);setTab("Assistente local");setFeedback("Aprendizado preparado. Revise e salve a configuração para ativar.");}}/>}{chat.intake && <div aria-label="Ficha do atendimento"><h3>Ficha do atendimento</h3>{chat.intake.urgent&&<p role="status"><strong>Prioridade técnica:</strong> foi relatado possível risco.</p>}{!!chat.intake.intents?.length&&<p><strong>Assuntos:</strong> {chat.intake.intents.join(", ")}.</p>}<dl>{([
  ["Serviço",chat.intake.service],["Problema relatado",chat.intake.symptom],["Desde quando",chat.intake.since],["Município",chat.intake.city],["Bairro",chat.intake.district],["Unidade",chat.intake.site],["Endereço",chat.intake.address],["Sala ou setor",chat.intake.room],["Equipamento",chat.intake.appliance],["Capacidade",chat.intake.capacity],["Tubulação de cobre",chat.intake.infrastructure],["Período indicado",chat.intake.preference],["Anexo recebido",chat.intake.media]
] as const).filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{!!chat.intake.technicalObservations?.length&&<><h4>Observações do cliente</h4><dl className={styles.selectedDetails}>{chat.intake.technicalObservations.map(observation=><div key={observation.key}><dt>{observation.label}</dt><dd>{observation.text}</dd></div>)}</dl><small>Relatos do cliente, não diagnóstico confirmado.</small></>}{chat.intake.lastQuestion&&<p><strong>Última pergunta:</strong> {chat.intake.lastQuestion}</p>}{!!chat.intake.responses?.length&&<details><summary>Respostas recentes aceitas pelo WhatsApp</summary><ul>{chat.intake.responses.map((answer,index)=><li key={answer.at+":"+index}>{answer.text}</li>)}</ul></details>}{chat.intake.pending.length>0&&<p><strong>Dados que faltam:</strong> {chat.intake.pending.join(", ")}.</p>}<p>Dados informados na conversa, ainda sujeitos à conferência da equipe.</p></div>}<button disabled={!canWrite || busy} onClick={() => void command("bot", { paused: !chat.botPaused })}>{chat.botPaused ? "Liberar para assistente" : "Pausar assistente"}</button>{chat.optOut && queue.actor.admin && <details><summary>Registrar nova autorização do cliente</summary><label>Como o cliente autorizou a retomada?<textarea value={consentReason} maxLength={500} onChange={event => setConsentReason(event.target.value)}/></label><button disabled={busy || consentReason.trim().length < 10} onClick={() => void command("consent", { text: consentReason })}>Registrar autorização e manter assistente pausado</button></details>}</section><section hidden={contextTab!=="Tarefa"} className={styles.contextPanel} aria-label="Tarefa de retorno">
          <h3>Próximo passo</h3><p>A tarefa fica vinculada a esta conversa e atribuída a quem a criar.</p>
          {chat.followUpTask?.status==="Pendente" ? <article className={styles.followUpTaskCard} data-status="pending">
            <span className={styles.badge}>{chat.followUpTask.sourceRule==="agenda-waitlist"?"LISTA DE ESPERA":chat.followUpTask.quoteReview?"REVISÃO "+chat.followUpTask.quoteReview.phase+"H":"RETORNO PENDENTE"}</span><strong>{chat.followUpTask.note}</strong>
            <small>Prazo: {stamp(chat.followUpTask.dueAt)}</small><small>Responsável: {chat.followUpTask.ownerName}</small>
            <button type="button" disabled={!canWrite||busy||(!queue.actor.admin&&chat.followUpTask.ownerUsername!==queue.actor.username&&!(chat.followUpTask.ownerUsername==="team:"+chat.sector&&queue.actor.writeSectors.includes(chat.sector)))} onClick={()=>void command("completeFollowUp",{taskId:chat.followUpTask?.id})}>Concluir tarefa</button>
          </article> : <form className={styles.followUpForm} onSubmit={event=>{event.preventDefault();if(!followUpDue||!followUpNote.trim()||!mayCreateFollowUp(chat))return;const [date,time]=followUpDue.split("T");const dueAt=followUpDueAt(date,time);if(!dueAt){setFeedback("Informe uma data e um horário de Brasília válidos.");return;}void command("followUp",{dueAt,text:followUpNote.trim()});}}>
            {chat.followUpTask?.status==="Concluída"&&<p>Último retorno concluído em {chat.followUpTask.completedAt?stamp(chat.followUpTask.completedAt):"data não informada"}.</p>}{chat.followUpTask?.status==="Cancelada"&&<p role="status">Retorno cancelado: {chat.followUpTask.cancelReason||"A conversa mudou."}</p>}
            <label>Data e horário de Brasília<input type="datetime-local" required value={followUpDue} onChange={event=>setFollowUpDue(event.target.value)}/></label>
            <label>O que precisa ser feito?<textarea required minLength={3} maxLength={300} value={followUpNote} onChange={event=>setFollowUpNote(event.target.value)} placeholder="Ex.: Retornar após enviar o orçamento"/></label>
            <small>O prazo aparece na fila e o responsável pode concluir por esta conversa.</small>
            <button type="submit" disabled={!canWrite||busy||!mayCreateFollowUp(chat)||!followUpDue||followUpNote.trim().length<3}>Criar tarefa de retorno</button>
          </form>}
        </section></>:<div className={styles.assistantEmpty}><section className={styles.contextIdle}><span className={styles.contextIdleIcon}><MousePointer2 size={27} aria-hidden="true"/></span><h3>Nenhuma conversa selecionada</h3><p>Abra uma conversa da fila para visualizar as informações e ações disponíveis.</p><dl>{([{icon:UserRound,label:"Cliente"},{icon:MessageSquare,label:"Canal"},{icon:Tag,label:"Tags"},{icon:Bell,label:"Lembretes"},{icon:UsersRound,label:"Responsável"},{icon:Flag,label:"Status do atendimento"}]).map(({icon:Icon,label})=><div key={label}><dt><Icon size={16} aria-hidden="true"/>{label}</dt><dd>—</dd></div>)}</dl><h3><Zap size={17} aria-hidden="true"/> Ações rápidas</h3><div className={styles.contextQuick}><button type="button" disabled><ArrowRightLeft size={19} aria-hidden="true"/> Transferir</button><button type="button" disabled><Check size={19} aria-hidden="true"/> Marcar respondida</button><button type="button" disabled><CalendarDays size={19} aria-hidden="true"/> Lembrete</button></div></section></div>}</div>{detailView!=="Detalhes"&&<section className={styles.detailHistory}><h3>{detailView==="Histórico"?"Histórico da conversa":"Anotações internas"}</h3>{!chat?<p>Selecione uma conversa para consultar os registros.</p>:<>{chat.messages.filter(item=>detailView==="Anotações"?item.direction==="note":item.direction!=="note").slice(-30).reverse().map(item=><article key={item.direction+":"+item.id}><small>{stamp(item.at)} · {item.actor||item.direction}</small><p>{item.text||"Sem texto"}</p></article>)}{!chat.messages.some(item=>detailView==="Anotações"?item.direction==="note":item.direction!=="note")&&<p>Nenhum registro carregado.</p>}{detailView==="Anotações"&&<button type="button" disabled={!canWrite} onClick={()=>{setNote(true);setMobilePane("conversa");}}>Adicionar nota interna</button>}</>}</section>}</aside>
    </div></>}
    {queue&&preferredUnavailable&&<section className={styles.panel}><h2>Caixa principal indisponível</h2><p>O número escolhido {formatWhatsAppNumber(defaultAccountNumber)} ainda não pôde ser confirmado. Não substituímos pelo outro número.</p><button type="button" onClick={()=>refreshWhatsAppAccounts()}>Conferir conexão</button><button type="button" onClick={()=>{setCrmChannelTarget(null);setDirectChannel(null);setTab("Outros WhatsApps");}}>Ver outros números</button></section>}
    
    {queue&&tab==="Outros WhatsApps"&&directChannel&&!directAccount&&<section className={styles.panel}><h2>Número não confirmado</h2><p>Não alteramos a caixa para outro número. Confira a conexão.</p><button type="button" onClick={()=>refreshWhatsAppAccounts()}>Atualizar contas</button></section>}
    {queue && ((tab === "Outros WhatsApps"&&(!directChannel||Boolean(directAccount)))||showPreferred) && <AdditionalWhatsAppInbox key={companyId+":"+queue.actor.username+":"+(showPreferred?preferredExtra:directChannel||"all")+":"+(activeAccount?.accountNumber||"unconfirmed")} companyId={companyId} operator={queue.actor.username} agentName={queue.actor.displayName} writeSectors={queue.actor.writeSectors} draftStore={extraDrafts} setDraftStore={setExtraDrafts} settings={queue.settings} serviceLevel={serviceLevelSettings} accounts={whatsappAccounts} defaultAccountNumber={defaultAccountNumber} initialContact={!showPreferred&&crmChannelTarget&&crmChannelTarget.channel===directChannel&&crmChannelTarget.accountNumber===directAccount?.accountNumber?crmChannelTarget.phone:""} initialChannel={showPreferred?preferredExtra:directChannel||"all"} initialWaiting={showPreferred&&waitingOnly} compact={showPreferred||Boolean(directChannel)} onAccountsChanged={refreshWhatsAppAccounts} admin={queue.actor.admin} onMain={phone=>{setPhysicalInbox(true);setTab("Atendimentos");setInboxChannel("whatsapp");setWebmailOpen(false);if(phone)selectConversation(phone);else setMobilePane("fila");}}/>}
    {queue?.actor.admin&&tab==="Grupos"&&<section className={styles.groupPage}><label className={styles.groupSelector}>Número de WhatsApp<select aria-label="Número de WhatsApp" value={groupChannel} onChange={e=>setGroupChannel(e.target.value as typeof groupChannel)}>{!groupAccount&&<option value={groupChannel}>Selecione um número confirmado</option>}{confirmedAccounts.map(a=><option key={a.channel} value={a.channel}>{a.label||"WhatsApp"} · {formatWhatsAppNumber(a.accountNumber)}</option>)}</select></label>{groupAccount?<GroupInbox key={companyId+":"+groupChannel+":"+groupAccount.accountNumber} companyId={companyId} channel={groupChannel} accountLabel={(groupAccount.label||"WhatsApp")+" · "+formatWhatsAppNumber(groupAccount.accountNumber)}/>:<p>Nenhum número confirmado selecionado.</p>}</section>}
    {queue && tab === "CRM" && <ChatCrmPipeline key={companyId+":"+queue.actor.username} companyId={companyId} accounts={confirmedAccounts} onOpenAdditional={target=>{if(!confirmedAccounts.some(a=>a.channel===target.channel&&a.accountNumber===target.accountNumber))return;setCrmChannelTarget(target);setDirectChannel(target.channel);setWebmailOpen(false);setInboxChannel("whatsapp");setTab("Outros WhatsApps");}} onOpenConversation={phone=>{selectConversation(phone);setTab("Atendimentos");}} onOpenFollowUp={(phone,draft)=>{selectConversation(phone);setFollowUpDue(draft?`${draft.due}T${draft.time&&/^(08|09|10|11|13|14|15|16|17):00$/.test(draft.time)?draft.time:"09:00"}`:"");setFollowUpNote(draft?.note??"");setDetailView("Detalhes");setContextTab("Tarefa");setAssistantOpen(true);setMobilePane("ficha");setTab("Atendimentos");}}>
      {queue.actor.admin && <ProspectCrmOverview key={companyId+":"+queue.actor.username} companyId={companyId} onOpenConversation={phone=>{selectConversation(phone);setTab("Atendimentos");}} onProspect={()=>setTab("Prospecção IA")} onVisit={draft=>{setVisitDraft({companyId,actor:queue.actor.username,draft});setWebmailOpen(false);setTab("Ações no sistema");}}/>}
      {queue.actor.admin && <CustomerReturnPortfolio key={"carteira:"+companyId+":"+queue.actor.username} companyId={companyId} companyName={queue.settings.companyName||""} onStart={startReturnConversation}/>}
      <ChatCrmConversationStages items={queue.items} actor={queue.actor} now={queueClock} hasMore={queue.hasMore} onLoadMore={()=>void loadQueue(queue.nextOffset)} onOpen={phone=>{selectConversation(phone);setTab("Atendimentos");}} onMove={moveCrmStage}/>
    </ChatCrmPipeline>}
    {queue && tab === "Ações no sistema" && <ChatdeskSystemActions workbench key={companyId+":"+(chat?.phone||"")+":"+(visitDraft?.draft.customerId||"")} companyId={companyId} phone={chat?.phone} name={chat?.name} intake={chat?.intake} onOrderScheduled={chat&&canWrite&&!chat.orderId?id=>void command("linkOrder",{orderId:id}):undefined} visitDraft={visitDraft?.companyId===companyId&&visitDraft.actor===queue.actor.username?visitDraft.draft:undefined}/>}
    {queue?.actor.admin && tab === "Lembretes" && <section className={`${styles.panel} ${compact.compactPanel}`} aria-label="Qualidade do atendimento"><details className={compact.panelDetails}><summary>Qualidade do atendimento · indicadores da fila</summary><div className={compact.inlineStats}><span>Aguardando resposta: <b>{queueSummary.waiting}</b></span><span>Sem responsável: <b>{queueSummary.unassigned}</b></span><span>Falhas de entrega na fila: <b>{queue.items.filter(item=>chatQueuePriority(item,queueClock).deliveryIssue).length}</b></span><span>Atualizados hoje: <b>{queueSummary.today}</b></span></div><p>Indicadores das conversas carregadas e autorizadas; não representam toda a base. Aceitação pelo WhatsApp não confirma entrega.</p><div className={styles.actions}><button type="button" onClick={()=>{setTab("Atendimentos");setWorkFilter("delivery");}}>Ver problemas de envio</button><button type="button" onClick={()=>{setTab("Atendimentos");setWorkFilter("unassigned");}}>Ver sem responsável</button></div></details></section>}
    {queue?.actor.admin && tab === "Lembretes" && <section className={`${styles.panel} ${compact.compactPanel}`} aria-label="Histórico de mensagens e lembretes"><h2>Histórico de mensagens e lembretes</h2><p>Tentativas registradas nesta empresa. Aceitação pelo servidor não comprova entrega.</p><div className={`${styles.historyFilters} ${compact.reminderFilters}`}><label>Telefone<input type="search" value={historyFilter} onChange={event => setHistoryFilter(event.target.value)} placeholder="Filtrar destinatário"/></label><label>Data<BrazilianScheduleInput kind="date" value={historyDate} onValueChange={setHistoryDate}/></label><button type="button" onClick={() => { setHistoryFilter(""); setHistoryDate(""); }}>Limpar filtros</button></div><small role="status">{filteredHistory.length} {filteredHistory.length===1?"tentativa":"tentativas"} na lista</small>{!filteredHistory.length?<p>{queue.history.length ? "Nenhum registro corresponde aos filtros." : "Nenhuma tentativa registrada."}</p>:<ul className={compact.recordList} aria-label="Tentativas de mensagens e lembretes" data-compact-reminder-list="">{filteredHistory.map((item,index)=>{const tone=item.status==="accepted"?"purple":item.status==="processing"?"warning":["blocked-optout","disconnected","failed"].includes(item.status)?"error":"warning"; return <li key={`${item.createdAt}-${index}`}><span className={compact.recordAvatar} data-tone={tone} aria-hidden="true"><Clock3 size={16}/></span><div><strong>{item.recipient}</strong><small>{stamp(item.createdAt)} (Brasília)</small>{item.error&&<small>{item.error}</small>}</div><span className={compact.statePill} data-tone={tone}>{statusLabel(item.status)||"Sem estado informado"}</span></li>;})}</ul>}</section>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Prospecção IA"||webmailOpen}><ProspectPanel key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId} operator={queue.actor.username} companyName={queue.settings.companyName||""} principalNumber={principalNumber||""} onCampaigns={()=>{setWebmailOpen(false);setAutomationView("Transmissões");setTab("Automações");}}/></div>}
    {queue?.actor.admin&&tab==="Automações"&&<nav className={`${styles.automationViews} ${compact.compactNav}`} aria-label="Seções de automações">{automationViews.map(view=><button key={view} type="button" aria-pressed={automationView===view} onClick={()=>setAutomationView(view)}>{view}</button>)}<button type="button" onClick={()=>setTab("Assistente local")}>Assistente da empresa <ChevronRight size={14} aria-hidden="true"/></button></nav>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Automações"||automationView!=="Rascunhos de mensagens"}><MessageFlowDrafts key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId} companyName={queue.settings.companyName}/></div>}
    {queue?.actor.admin&&companyId&&<div hidden={tab!=="Automações"||automationView!=="Transmissões"}><BroadcastDraftPanel key={JSON.stringify([companyId,queue.actor.username])} companyId={companyId}/></div>}
    {queue?.actor.admin && tab === "Automações" && automationView==="Fluxos de conversa" && settings && <section className={`${styles.panel} ${styles.automationStatusCompact} ${compact.compactPanel}`} aria-label="Situação do atendimento automático"><h2><Bot size={19}/> Estado do assistente</h2><p><strong>{queue.settings.botEnabled ? queue.settings.botTestPhone ? "Habilitado apenas para o número de teste" : "Habilitado para novas conversas de clientes" : "Assistente geral desativado"}</strong> • {(queue.settings.flows||[]).filter(flow=>flow.enabled).length} fluxos ativos na configuração salva.</p>{queue.settings.botEnabled&&queue.settings.botTestPhone&&<p className={styles.receptionHealth} data-status-tone="warning" role="status"><strong>Modo de teste: novos clientes ainda não recebem respostas automáticas.</strong> Confirme o recebimento e as regras antes de ampliar a automação para a empresa.</p>}<details><summary>Como funciona</summary><p>Os fluxos complementam a interpretação de mensagens novas. Quando não houver uma regra, o assistente usa o contexto disponível para esclarecer a solicitação ou encaminhar à equipe. A configuração habilitada não confirma conexão nem entrega no WhatsApp.</p></details><button type="button" onClick={()=>setTab("Assistente local")}>Configurar assistente geral <ChevronRight size={15}/></button><button type="button" onClick={()=>setTab("Conexão")}>Ver conexão WhatsApp <Plug size={15}/></button></section>}
    {queue?.actor.admin && tab === "Automações" && settings && <div className={styles.automationViewBody} hidden={automationView!=="Fluxos de conversa"}><ChatAutomationBuilder key={companyId} botEnabled={settings.botEnabled} testMode={Boolean(settings.botTestPhone)} flows={settings.flows||[]} onChange={flows=>setSettings({...settings,flows})} onSave={()=>void saveSettings()} saving={busy}/></div>}
    {queue?.actor.admin && tab==="Automações" && <div className={styles.automationViewBody} hidden={automationView!=="Monitor de execução"}><AutonomousMonitor key={companyId+":"+queue.actor.username} companyId={companyId}/></div>}
    {queue?.actor.admin && tab==="Assistente local" && settings && <div className={styles.assistantWorkbench} aria-label="Configuração ProAR IA">
      <header className={`${styles.assistantWorkbenchHeader} ${compact.compactHeader}`}><div><h2>Assistente da empresa</h2><div className={styles.assistantSavedState}><span data-mode={queue.settings.botEnabled?"active":"paused"}>{queue.settings.botEnabled?"Respostas ativas":"Respostas pausadas"}</span><span data-mode={queue.settings.botTestPhone?"pilot":"neutral"}>{queue.settings.botTestPhone?"Somente número de teste":"Sem restrição de teste configurada"}</span></div><small>Estado salvo. As alterações nas seções abaixo precisam ser salvas; conexão e entrega são verificadas separadamente.</small></div><button type="button" disabled={busy} onClick={()=>void saveSettings()}>{busy?"Salvando…":"Salvar configuração da empresa"}</button></header>
      <nav className={`${styles.assistantWorkbenchNav} ${compact.compactNav}`} aria-label="Seções do assistente">{assistantViews.map(view=><button key={view} type="button" aria-pressed={assistantView===view} onClick={()=>setAssistantView(view)}>{view}</button>)}</nav>
      <div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Monitoramento"} aria-label="Monitoramento"><IAChannelReadiness companyId={companyId} accounts={whatsappAccounts} available={accountsAvailable} settings={queue.settings} onRefresh={refreshWhatsAppAccounts}/><AutonomousMonitor key={companyId+":"+queue.actor.username} companyId={companyId}/></div>
      <section className={`${styles.panel} ${compact.compactPanel}`} aria-label="Configurações de operação" hidden={assistantView==="Monitoramento"}>
      <div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Regras e respostas"}><h3>Regras e modelos de resposta</h3><div className={styles.botSwitch}><span><b>Respostas automáticas para mensagens novas</b><small>{settings.botEnabled ? "Ativo" : "Desativado"}</small></span><button type="button" aria-pressed={settings.botEnabled} disabled={busy} onClick={() => void toggleBotEnabled()}>{settings.botEnabled ? "Desativar" : "Ativar"}</button></div><p>Responde a novas mensagens elegíveis usando o contexto da conversa, os fluxos e as informações configuradas da empresa. Não reenvia respostas ao histórico, não inventa preços, diagnósticos nem disponibilidade, e respeita o atendimento humano.</p><label>Nome da empresa nas respostas<input maxLength={100} value={settings.companyName} onChange={event => setSettings({ ...settings, companyName: event.target.value })}/></label><label>Saudação opcional<textarea aria-label="Saudação opcional" maxLength={500} value={settings.greeting} onChange={event => setSettings({ ...settings, greeting: event.target.value })}/></label></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Serviços autorizados"}><fieldset className={`${styles.replyEditor} ${compact.formCompact}`}><legend>ProAR IA autônoma • WhatsApp principal</legend><p>Autorize apenas serviços com preço fixo e duração registrada. No agendamento, o cliente confirma a oferta e o ProAR verifica novamente o horário. Sem endereço e cadastro confirmados, a equipe assume.</p><label><input type="checkbox" checked={settings.autonomous?.enabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),enabled:event.target.checked,bookingEnabled:event.target.checked&&settings.autonomous?.bookingEnabled===true,rescheduleEnabled:event.target.checked&&settings.autonomous?.rescheduleEnabled===true,waitlistEnabled:event.target.checked&&settings.autonomous?.waitlistEnabled===true,waitlistNotifyEnabled:event.target.checked&&settings.autonomous?.waitlistNotifyEnabled===true,quoteConversionEnabled:event.target.checked&&settings.autonomous?.quoteConversionEnabled===true,serviceStatusNotifyEnabled:event.target.checked&&settings.autonomous?.serviceStatusNotifyEnabled===true,relationshipNotifyEnabled:event.target.checked&&settings.autonomous?.relationshipNotifyEnabled===true,selfServiceEnabled:event.target.checked&&settings.autonomous?.selfServiceEnabled===true,appointmentReminderPilotEnabled:event.target.checked&&settings.autonomous?.appointmentReminderPilotEnabled===true}})}/> Responder valores de serviços autorizados</label><label><input type="checkbox" disabled={!settings.autonomous?.enabled} checked={settings.autonomous?.bookingEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),bookingEnabled:event.target.checked,rescheduleEnabled:event.target.checked&&settings.autonomous?.rescheduleEnabled===true,waitlistEnabled:event.target.checked&&settings.autonomous?.waitlistEnabled===true,waitlistNotifyEnabled:event.target.checked&&settings.autonomous?.waitlistNotifyEnabled===true}})}/> Oferecer horários e agendar após confirmação</label><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.autonomous?.bookingEnabled} checked={settings.autonomous?.rescheduleEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),rescheduleEnabled:event.target.checked}})}/> Permitir reagendamento da mesma OS autônoma após novo aceite</label><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.autonomous?.bookingEnabled} checked={settings.autonomous?.waitlistEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),waitlistEnabled:event.target.checked,waitlistNotifyEnabled:event.target.checked&&settings.autonomous?.waitlistNotifyEnabled===true}})}/> Lista de espera por vaga solicitada pelo cliente</label><small>Cria tarefa interna de encaixe, sem reservar.</small><label><input type="checkbox" disabled={!settings.botTestPhone||!settings.autonomous?.enabled||!settings.autonomous?.bookingEnabled||!settings.autonomous?.waitlistEnabled} checked={settings.autonomous?.waitlistNotifyEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),waitlistNotifyEnabled:event.target.checked}})}/> Piloto: aviso único de vaga solicitado pelo cliente</label><small>Somente o contato de teste com consentimento explícito, conta comprovada e habilitação operacional do servidor. Não reserva horário sem nova confirmação.</small><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.botTestPhone} checked={settings.autonomous?.quoteConversionEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),quoteConversionEnabled:event.target.checked}})}/> Piloto: abrir OS após aceite explícito de orçamento</label><small>Somente o contato de teste, proposta vigente recebida na conta comprovada e autorização específica do cliente. Sem reservar horário, técnico, estoque ou cobrança.</small><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.botTestPhone} checked={settings.autonomous?.serviceStatusNotifyEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),serviceStatusNotifyEnabled:event.target.checked}})}/> Piloto: avisar status real da OS</label><small>Somente a OS vinculada ao contato de teste, com autorização de atualizações e conta física comprovada. Não inventa motivo de atraso, peça, prazo ou previsão de chegada.</small><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.botTestPhone} checked={settings.autonomous?.relationshipNotifyEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),relationshipNotifyEnabled:event.target.checked}})}/> Piloto: pós-venda e retorno de orçamento</label><small>Somente contato de teste, consentimento comprovado, janela comercial e de atendimento, vínculo e estado atual do registro. Não envia promoção nem renova contrato automaticamente. Fora da janela, a equipe revisa o retorno.</small><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.botTestPhone} checked={settings.autonomous?.selfServiceEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),selfServiceEnabled:event.target.checked}})}/> Piloto: consulta de OS, pagamento e retorno com identidade verificada</label><small>O cliente informa o número e endereço da própria OS. A IA consulta o cadastro pelo telefone, não divulga dados de terceiros nem emite cobrança, garante cobertura ou abre nova OS sem autorização.</small><label><input type="checkbox" disabled={!settings.autonomous?.enabled||!settings.botTestPhone} checked={settings.autonomous?.appointmentReminderPilotEnabled===true} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),appointmentReminderPilotEnabled:event.target.checked}})}/> Piloto: lembrete de agendamento no mesmo WhatsApp</label><small>Somente contato de teste, OS com consentimento e prazo de lembrete configurado, horário de atendimento e janela de 24h iniciada pelo cliente. A resposta confirma presença ou solicita reagendamento, sem mudar o horário.</small><small>Piloto: requer a OS já agendada pela IA, cliente/endereço e nova data/hora confirmados. Formato REAGENDAR OS-… | DD/MM/AAAA | HH:MM | endereço completo. Não cria outra OS nem altera o preço.</small><label>Tabela comercial<select value={settings.autonomous?.table||"Padrão"} onChange={event=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),table:event.target.value as BudgetPriceTable}})}>{BUDGET_PRICE_TABLES.map(table=><option key={table}>{table}</option>)}</select></label><AutonomousServicePicker key={companyId} companyId={companyId} config={settings.autonomous||defaultAutonomousConfig} onChange={serviceIds=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),serviceIds,serviceQualifications:(settings.autonomous?.serviceQualifications??[]).filter(row=>serviceIds.includes(row.serviceId))}})} onQualificationsChange={serviceQualifications=>setSettings({...settings,autonomous:{...(settings.autonomous||defaultAutonomousConfig),serviceQualifications}})}/><small>Primeiro valide no número de teste. A ativação geral do assistente continua separada.</small></fieldset></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Equipe e horários"&&assistantView!=="Aprendizado"}><CompanyAttendanceProfile view={assistantView==="Aprendizado"?"learning":"profile"} key={companyId+":"+settings.revision} value={settings.profile} onChange={profile=>setSettings({...settings,profile})}/></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Testes e piloto"}><TechnicalRelaySimulator key={companyId} companyId={companyId}/><label>Número de teste (opcional)<input type="tel" maxLength={40} value={settings.botTestPhone || ""} onChange={event => setSettings({ ...settings, botTestPhone: event.target.value })}/></label><p>Com um número de teste, somente ele recebe respostas automáticas. Salve deixando o campo vazio para liberar o atendimento aos clientes.</p></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Equipe e horários"}><fieldset className={`${styles.replyEditor} ${compact.formCompact}`}><legend>Expediente da equipe (horário de Brasília)</legend><p>Configure os dias atendidos. Deixe fechados os dias sem expediente. O aviso não promete atendimento imediato.</p>{(["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]).map((day,index)=>{
      const row=settings.businessHours?.find(item=>item.day===index);
      return <div key={day} className={styles.replyEditorRow}><strong>{day}</strong>
        <label>Abertura<input aria-label={day+" abertura"} type="time" value={row?.opens||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:event.target.value,closes:row?.closes||""}]})}/></label>
        <label>Fechamento<input aria-label={day+" fechamento"} type="time" value={row?.closes||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:row?.opens||"",closes:event.target.value}]})}/></label>
        <button type="button" disabled={!row} onClick={()=>setSettings({...settings,businessHours:(settings.businessHours||[]).filter(item=>item.day!==index)})}>Marcar fechado</button>
      </div>;
    })}</fieldset><fieldset className={`${styles.replyEditor} ${compact.formCompact}`}><legend>Metas de resposta (SLA) e distribuição</legend><p>Prazo para a primeira resposta humana, contado só no horário de atendimento acima, descontando pausas e dias fechados cadastrados abaixo. Sem expediente registrado, o SLA não é calculado; a espera corrida continua visível. A fila avisa quando há mais de 30 minutos úteis sem resposta. Na Supervisão da fila, "Distribuir fila" entrega as conversas sem responsável ao atendente do setor com menos conversas abertas.</p>
      <fieldset><legend>Dias fechados e pausas do SLA</legend><p>Informe somente feriados ou datas em que a PolarTech realmente não atende. Essas exceções são usadas no cálculo interno, sem enviar mensagens automáticas.</p>
      {(serviceLevelDraft.calendar?.closedDates||[]).map((date,index)=><div key={index} className={styles.replyEditorRow}><label>Dia fechado<input type="date" lang="pt-BR" value={date} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,calendar:{closedDates:(serviceLevelDraft.calendar?.closedDates||[]).map((value,pos)=>pos===index?event.target.value:value),breaks:serviceLevelDraft.calendar?.breaks||[]}}})}/></label><button type="button" onClick={()=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,calendar:{closedDates:(serviceLevelDraft.calendar?.closedDates||[]).filter((_,pos)=>pos!==index),breaks:serviceLevelDraft.calendar?.breaks||[]}}})}>Remover data</button></div>)}
      <button type="button" disabled={(serviceLevelDraft.calendar?.closedDates.length||0)>=366} onClick={()=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,calendar:{closedDates:[...(serviceLevelDraft.calendar?.closedDates||[]),""],breaks:serviceLevelDraft.calendar?.breaks||[]}}})}>Adicionar dia fechado</button>
      {(["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]).map((day,index)=>{const pause=serviceLevelDraft.calendar?.breaks.find(row=>row.day===index);const setPause=(opens:string,closes:string)=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,calendar:{closedDates:serviceLevelDraft.calendar?.closedDates||[],breaks:[...(serviceLevelDraft.calendar?.breaks||[]).filter(row=>row.day!==index),...(opens||closes?[{day:index,opens,closes}]:[])]}}});return <div key={day} className={styles.replyEditorRow}><strong>{day}</strong><label>Início da pausa<input aria-label={day+" início da pausa"} type="time" value={pause?.opens||""} onChange={event=>setPause(event.target.value,pause?.closes||"")}/></label><label>Fim da pausa<input aria-label={day+" fim da pausa"} type="time" value={pause?.closes||""} onChange={event=>setPause(pause?.opens||"",event.target.value)}/></label><button type="button" disabled={!pause} onClick={()=>setPause("","")}>Remover pausa</button></div>;})}</fieldset>
      {(["Geral","Técnico","Financeiro","Comercial","PMOC"] as const).map(sectorName=><label key={sectorName}>{sectorName} (minutos)<input type="number" min={5} max={2880} value={serviceLevelDraft.targets[sectorName]} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,targets:{...serviceLevelDraft.targets,[sectorName]:Number(event.target.value)}}})}/></label>)}
      <label>Urgente, qualquer setor (minutos)<input type="number" min={5} max={240} value={serviceLevelDraft.urgentMinutes} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,urgentMinutes:Number(event.target.value)}})}/></label>
      <label><input type="checkbox" checked={serviceLevelDraft.autoDistribute===true} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,autoDistribute:event.target.checked}})}/> Distribuir automaticamente as conversas que saírem do robô sem responsável (pelo setor e pela menor fila dos atendentes abaixo)</label>
      <label>Encerrar conversas paradas após (dias sem resposta do cliente, 0 = nunca)<input type="number" min={0} max={60} value={serviceLevelDraft.autoCloseDays??0} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,autoCloseDays:Number(event.target.value)}})}/></label>
      <label>Alerta de risco ao atingir<select value={serviceLevelDraft.warnRatio} onChange={event=>setSettings({...settings,serviceLevel:{...serviceLevelDraft,warnRatio:Number(event.target.value)}})}><option value={0.5}>50% da meta</option><option value={0.75}>75% da meta</option><option value={0.9}>90% da meta</option></select></label>
      <label>Atendentes da distribuição — um por linha: usuário | nome | setores separados por vírgula<textarea rows={5} placeholder={"bruna | Bruna | Geral, Comercial\nrafael.augusto | Rafael | Geral, Financeiro"} value={agentsDraft ?? serviceLevelDraft.agents.map(agent=>`${agent.username} | ${agent.displayName} | ${agent.sectors.join(", ")}`).join("\n")} onChange={event=>{const text=event.target.value;setAgentsDraft(text);setSettings({...settings,serviceLevel:{...serviceLevelDraft,agents:text.split("\n").map(line=>line.trim()).filter(Boolean).map(line=>{const [username="",displayName="",sectors=""]=line.split("|").map(part=>part.trim());return {username,displayName:displayName||username,sectors:sectors.split(",").map(part=>part.trim()).filter(Boolean) as ServiceLevelSettings["agents"][number]["sectors"]};})}});}}/></label>
    </fieldset></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Testes e piloto"}><fieldset className={`${styles.replyEditor} ${compact.formCompact}`}><legend>Acompanhamento do piloto</legend><p>Envia no máximo um lembrete por pergunta pendente, apenas no número de teste, dentro do expediente e após entrega confirmada.</p><label><input type="checkbox" disabled={!settings.botTestPhone || !settings.businessHours?.length} checked={settings.followUp?.enabled||false} onChange={event=>setSettings({...settings,followUp:{enabled:event.target.checked,delayMinutes:settings.followUp?.delayMinutes??120,enabledAt:settings.followUp?.enabledAt||""}})}/>Permitir lembrete de conversa sem resposta no piloto</label><label>Prazo do lembrete em minutos<input type="number" min={15} max={1380} value={settings.followUp?.delayMinutes??120} onChange={event=>setSettings({...settings,followUp:{enabled:settings.followUp?.enabled||false,delayMinutes:Number(event.target.value),enabledAt:settings.followUp?.enabledAt||""}})}/></label></fieldset><p>Conecte o WhatsApp da empresa para receber e responder às novas mensagens. Ao assumir uma conversa, o colaborador pausa o assistente naquele atendimento.</p></div><div className={styles.assistantWorkbenchPanel} hidden={assistantView!=="Regras e respostas"}><fieldset className={`${styles.replyEditor} ${compact.formCompact}`}><legend>Respostas rápidas da empresa</legend><p>Os atalhos preenchem a resposta para revisão. Digite um atalho e pressione Tab, ou clique no botão abaixo da conversa.</p><p>Variáveis que você pode usar no texto: {quickReplyVariables.map(variable=>`{{${variable.key}}} (${variable.label})`).join(", ")}. Se o dado não existir na conversa, a variável fica no texto para você completar antes de enviar.</p>{(settings.quickReplies ?? defaultChatQuickReplies).map((reply,index)=><div key={index} className={styles.replyEditorRow}><label>Atalho<input value={reply.shortcut} maxLength={25} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,shortcut:event.target.value}:item)})}/></label><label>Setor<select value={reply.sector} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,sector:event.target.value as typeof item.sector}:item)})}>{["Todos",...chatSectors].map(sector=><option key={sector}>{sector}</option>)}</select></label><label className={styles.replyText}>Texto<textarea value={reply.text} maxLength={1200} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,text:event.target.value}:item)})}/></label><button type="button" onClick={()=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).filter((_,position)=>position!==index)})}>Remover atalho</button></div>)}<button type="button" disabled={(settings.quickReplies ?? defaultChatQuickReplies).length>=30} onClick={()=>setSettings({...settings,quickReplies:[...(settings.quickReplies ?? defaultChatQuickReplies),{shortcut:`/nova${Date.now()}`,sector:"Todos",text:"Edite a resposta para sua empresa."}]})}>Adicionar resposta rápida</button></fieldset></div></section></div>}
    {queue?.actor.admin && tab === "Conexão" && <section className={`${styles.panel} ${styles.connectionWorkbench} ${compact.compactPanel}`} data-whatsapp-connection="" aria-label="Conexões da empresa"><header className={`${styles.connectionMonitorHeader} ${compact.compactHeader}`}><div><h2>Conexões da empresa</h2><small>Geral e Comercial são identificações por número, não nomes fixos de instâncias.</small></div><button data-whatsapp-primary="" type="button" onClick={()=>{setCrmChannelTarget(null);setDirectChannel(null);setTab("Outros WhatsApps");setWebmailOpen(false);}}>Gerenciar outros WhatsApps</button></header><IntegrationReceptionMonitor key={"integrations:"+companyId+":"+queue.actor.username} companyId={companyId} accounts={whatsappAccounts} accountsAvailable={accountsAvailable} defaultAccountNumber={defaultAccountNumber}/><details className={styles.connectionDetails}><summary>Configuração da conexão física principal</summary><WhatsAppWebConnection key={companyId} companyId={companyId}/></details><details className={styles.connectionDetails}><summary>Recebimento e diagnóstico da conexão principal</summary><p>Ative o recebimento somente quando necessário. O diagnóstico é apenas uma consulta.</p><button data-whatsapp-primary="" disabled={busy} onClick={() => void configureInbound()}>Ativar recebimento de mensagens</button><ReceptionDiagnosis key={"reception:"+companyId+":"+queue.actor.username} companyId={companyId}/></details></section>}
    </div>
    {queue && <div className={styles.webmailPane} data-dock-hidden={!webmailOpen&&(tab!=="Atendimentos"||showPreferred||preferredUnavailable)}>
      <button type="button" className={styles.mailBack} hidden={!webmailOpen} onClick={()=>{setWebmailOpen(false);setMobilePane("fila");}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à fila</button>
      <Webmail admin={queue.actor.admin} companyName={queue.settings.companyName||"da empresa"} onInbox={updateInbox} onSelection={setMailSelection} onPalette={setMailPalette} request={mailRequest} key={companyId+":"+queue.actor.username} companyId={companyId} operator={queue.actor.username} canWrite={queue.actor.canWrite} expanded={webmailOpen} fullMailbox={fullMailbox} onMailboxView={setFullMailbox} onOpen={()=>openBox()}/>
    </div>}
    </div>
    <footer className={styles.footer}><span>ProAR • Central de relacionamento</span><span><ShieldCheck size={12}/> Informações protegidas por empresa e perfil de acesso</span></footer>
    </div>
  </main>;
}
