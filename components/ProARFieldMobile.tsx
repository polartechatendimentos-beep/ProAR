"use client";

import {authorizedAgendaFieldOrder} from "../lib/agenda-mobile-actions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
const MobileTechnicalLibrary=dynamic(()=>import("./MobileTechnicalLibrary").then(m=>m.MobileTechnicalLibrary));
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ChevronRight,
  ClipboardList, CloudOff, Home, MapPin, Menu, RefreshCw,
  Search, ShieldCheck, Smartphone, UserRound, Wifi,
} from "lucide-react";
import {fieldBrandModules,fieldNavBrand,moduleBrandTone} from "../lib/proar-brand-palette";
import {ProarModuleTitle} from "./ProarModuleTitle";
import {orderVisualTone} from "@/lib/proar-visual-status";
import {MobileLogin} from "./MobileLogin";
import {useMobilePreferences} from "./useMobilePreferences";
import {MobileOwnerPanel} from "./MobileOwnerPanel";
import {MobileWorkQueueInsights} from "./MobileWorkQueueInsights";
import { MobileRouteControls } from "./MobileRouteControls";
import { MobilePunchClock } from "./MobilePunchClock";
import { FieldSupportPanel } from "./FieldSupportPanel";
import { FieldOrderReceipt } from "./FieldOrderReceipt";
import {MobileRecoveryPanel} from "./MobileRecoveryPanel";
import {createDayPackage,readOfflineLease,rememberOfflineLease,clearOfflineLease,createOfflineSnapshot,readOfflineSnapshotLease,rememberOfflineSnapshotLease,clearOfflineSnapshotLease,type MobileDayData} from "@/lib/mobile-day-policy";
import {loadDayPackage,saveDayPackage,loadOfflineSnapshot,saveOfflineSnapshot,clearOtherOfflineSnapshots,clearOfflineSnapshot,removeDayOrder} from "@/lib/mobile-day-cache";
import { listPendingOrderDrafts } from "@/lib/mobile-order-drafts";
import { MOBILE_RELEASE } from "@/lib/mobile-release";
import {mobileOrderFilterTone} from "@/lib/operational-ux";
import { filterFieldOrders, fieldOrderTone, openFieldWorkQueue, type OrderFilter } from "@/lib/mobile-order-display";
import { FieldOrderEditor } from "./FieldOrderEditor";
import {fieldDateTime,allowedMobileOrder} from "@/lib/mobile-field-presentation";
import { mobileWeekDates } from "@/lib/mobile-agenda";
import { isOpenMobileOrder,type MobileFieldOrder } from "@/lib/mobile-field";
import styles from "./ProARFieldMobile.module.css";
import {MobileThemeControl,useMobileTheme} from "./MobileThemeControl";
import {mobileSupervision} from "@/lib/mobile-experience";
import {customerHistory,dayClosingSummary} from "@/lib/field-day-summary";

type FieldOrder = MobileFieldOrder;
type FieldData = MobileDayData;
const EMPTY_ORDERS:FieldOrder[]=[];
type Tab = "inicio" | "agenda" | "ordens" | "central" | "mais" | "acervo";

function todayISO() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
function formatDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value || "Data a definir";
  const [y, m, d] = value.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
function statusTone(value: string) {
  if (!isOpenMobileOrder(value) && !/cancelad/i.test(value)) return styles.statusDone;
  if (/^agendad[oa]$/i.test(value.trim())) return styles.statusScheduled;
  if (/andamento|execu[cç][aã]o|iniciad/i.test(value)) return styles.statusActive;
  if (/cancelad|atrasad/i.test(value)) return styles.statusAlert;
  return styles.statusPending;
}
function fieldStatusAccent(value:string) { return /^agendad[oa]$/i.test(value.trim()) ? "emerald" : orderVisualTone(value); }
function displayTime(value: string) {
  return /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : value || "A definir";
}
function usableAddress(value: string | undefined) {
  const address=(value||"").trim();
  return address&&!/^(?:0+(?:[.,]0+)?|null|undefined|n.?a|-)$/i.test(address)?address:"";
}
function OrderCard({ order, onOpen, compact=false }: { order: FieldOrder; onOpen: () => void; compact?:boolean }) {
  const today=todayISO(),late=filterFieldOrders([order],"","overdue",today).length>0;
  const state=late?"Atrasada":order.status||"Sem status";
  return <button type="button" className={`${styles.orderCard} ${compact?styles.orderCompact:""} ${styles[`${fieldOrderTone(order,todayISO())}Card`]}`} onClick={onOpen} aria-label={`Consultar ${order.id} • ${order.client||"Cliente não identificado"} • ${order.service||"Atendimento técnico"}`} data-proar-field-card="">
    <span className={styles.orderTop}><strong>{order.id}</strong><span className={`${styles.status} ${statusTone(state)}`} data-proar-field-state="" data-proar-tone={fieldStatusAccent(state)}>{state}</span></span>
    <strong className={styles.orderClient} data-proar-field-client="">{order.client || "Cliente não identificado"}</strong>
    <span className={styles.orderTitle} data-proar-field-service="">{order.service || "Atendimento técnico"}</span>
    <span className={styles.orderMuted}>{[order.unit, order.tech, late && order.status!==state ? order.status : "", order.equipmentIds.length ? `${order.equipmentIds.length} equipamento(s)` : ""].filter(Boolean).join(" · ")}</span>
    <span className={styles.orderBottom}><span className={styles.fieldTime}><CalendarDays size={14}/>{formatDate(order.date)} · {displayTime(order.time)}</span><ChevronRight size={18}/></span>
  </button>;
}

export function ProARFieldMobile() {
  const appearance=useMobileTheme();
  const requestAbort=useRef<AbortController|null>(null),generation=useRef(0);
  const snapshotTag = useRef("");
  const lastFullSync = useRef(0);
  const [syncUnavailable, setSyncUnavailable] = useState(false);
  const [offlineNotice,setOfflineNotice]=useState(""),[offlineCopy,setOfflineCopy]=useState(false);
  const [offlineNoticeError,setOfflineNoticeError]=useState(false);
  const [tab, setTab] = useState<Tab>("inicio");
  const [data, setData] = useState<FieldData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sunlightMode, setSunlightMode] = useState(false);
  const [error, setError] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [online, setOnline] = useState(true);
  const [query, setQuery] = useState("");
  const orderPageSize=20;
  const [visibleLimit,setVisibleLimit]=useState(orderPageSize);
  const [orderFilter,setOrderFilter]=useState<OrderFilter>("open"),[pendingState,setPendingState]=useState<{scope:string;orders:FieldOrder[]}>({scope:"",orders:[]}),[versionNotice,setVersionNotice]=useState(""),[updateAvailable,setUpdateAvailable]=useState(false);
  const preferences=useMobilePreferences(data?.user.scope);
  const {sort:orderSort,compact:compactOrders,favorite:favoriteFilter,group:groupOrders}=preferences.value;
  const setOrderSort=(sort:typeof orderSort)=>preferences.update({sort});
  const setCompactOrders=(compact:boolean)=>preferences.update({compact});
  const setFavoriteFilter=(favorite:OrderFilter)=>preferences.update({favorite});
  const setGroupOrders=(group:boolean)=>preferences.update({group});
  const [showMoreOrderFilters,setShowMoreOrderFilters]=useState(false);
  const agendaLinkHandled=useRef(false);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(()=>{const frame=requestAnimationFrame(()=>window.scrollTo({top:0,behavior:"instant"}));return()=>cancelAnimationFrame(frame);},[selected,tab]);
  const [catalogReceipt,setCatalogReceipt]=useState<import("@/lib/mobile-service-catalog").FieldCatalogReceipt>();
  const [executionSavedFor,setExecutionSavedFor]=useState<string|null>(null);
  const [day, setDay] = useState(todayISO);
  const [agendaMode,setAgendaMode]=useState<"day"|"week">("day");
  const [mapApp,setMapApp]=useState("google");
  const [completion,setCompletion]=useState<{orderId:string;completedAt:string}|null>(null);
  const restoreOfflineSnapshot=useCallback(async(run:number)=>{
    const lease=readOfflineSnapshotLease(localStorage),cached=lease?await loadOfflineSnapshot(lease.scope):null;
    const currentLease=readOfflineSnapshotLease(localStorage);
    if(run!==generation.current||!lease||!currentLease||currentLease.scope!==lease.scope||currentLease.preparedAt!==lease.preparedAt||currentLease.validUntil!==lease.validUntil||!cached||cached.preparedAt!==lease.preparedAt||cached.validUntil!==lease.validUntil)return false;
    snapshotTag.current = "";
    setData({...cached.data,connected:false});setOfflineNoticeError(false);setOfflineCopy(true);setLoginRequired(false);setOnline(false);setError("");
    setOfflineNotice(`Cópia local com ${cached.data.orders.length} OS, atualizada em ${fieldDateTime(cached.preparedAt)}. Leitura autorizada até ${fieldDateTime(cached.validUntil)} (Brasília).`);
    return true;
  },[]);
  const refresh = useCallback(async (background = false) => {
    if (background && requestAbort.current) return;
    const run=++generation.current;requestAbort.current?.abort();const controller=new AbortController();requestAbort.current=controller;
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    if (!background) { setLoading(true); setError(""); }
    try {
      if (!navigator.onLine) {
        if(run!==generation.current)return;
        if(await restoreOfflineSnapshot(run))return;
        setData(null);setSelected(null);
        throw new Error("Este aparelho ainda não tem uma cópia offline válida. Entre com conexão para carregar as ordens de serviço.");
      }
      let response:Response;
      const tag = background && Date.now() - lastFullSync.current < 300000 ? snapshotTag.current : "";
      try {
        response = await fetch("/api/mobile/bootstrap", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
          headers: tag ? { "If-None-Match": tag } : undefined,
        });
      } catch (reason) {
        if (run !== generation.current) return;
        if (background) { setSyncUnavailable(true); return; }
        if (await restoreOfflineSnapshot(run)) return;
        throw reason;
      }
      if (run !== generation.current || controller.signal.aborted) return;
      if (response.status === 304) {
        setOnline(true);
        setSyncUnavailable(false);
        return;
      }
      if(response.status===401||response.status===403){snapshotTag.current="";setData(null);setSelected(null);clearOfflineSnapshotLease(localStorage);try{clearOfflineLease(sessionStorage);}catch{}setLoginRequired(response.status===401);throw new Error("A sessão ou a permissão precisa ser atualizada.");}
      const result = await response.json();
      if(run!==generation.current||controller.signal.aborted)return;
      if (!response.ok) {
        if (background && response.status !== 401 && response.status !== 403) {
          setSyncUnavailable(true);
          return;
        }
        if(response.status>=500&&await restoreOfflineSnapshot(run))return;
        setLoginRequired(response.status === 401);
        throw new Error(result.error || "Não foi possível carregar os atendimentos.");
      }
      snapshotTag.current = response.headers.get("etag") || "";
      lastFullSync.current = Date.now();
      setOnline(true);
      setSyncUnavailable(false);
      setLoginRequired(false);
      setData(result as FieldData);setOfflineCopy(false);setOfflineNotice("");setOfflineNoticeError(false);
      if(!agendaLinkHandled.current){
        agendaLinkHandled.current=true;
        const requested=new URLSearchParams(window.location.search).has("os");
        const allowed=authorizedAgendaFieldOrder(window.location.search,result.orders,result.user.canEdit);
        if(allowed){setSelected(allowed);setTab("ordens");}
        else if(requested)setError("Esta OS não está disponível para execução no seu perfil.");
      }
      try{
        const snapshot=createOfflineSnapshot(result as FieldData,Date.now());await clearOtherOfflineSnapshots(snapshot.scope);await saveOfflineSnapshot(snapshot);
        if(run!==generation.current||controller.signal.aborted)return;
        rememberOfflineSnapshotLease(localStorage,snapshot);
        try{const previous=await loadDayPackage(result.user.scope);const pack=createDayPackage(result as FieldData,Date.now(),previous?.selectedOrderIds);await saveDayPackage(pack);rememberOfflineLease(sessionStorage,pack);}catch{}
        setOfflineNotice(`${snapshot.data.orders.length} OS autorizadas neste aparelho. Leitura offline até ${fieldDateTime(snapshot.validUntil)} (Brasília; limite de 8 horas e da sessão).`);
      }catch{setOfflineNoticeError(true);setOfflineNotice("Dados carregados do servidor; não foi possível confirmar a cópia offline. Seus rascunhos continuam separados.");}
    } catch (reason) {
      if (run !== generation.current) return;
      if (background && (reason instanceof SyntaxError || controller.signal.aborted)) {
        setSyncUnavailable(true);
        return;
      }
      if(!navigator.onLine){setData(null);setSelected(null);}
      if(navigator.onLine&&reason instanceof SyntaxError&&await restoreOfflineSnapshot(run))return;
      setError(reason instanceof Error ? reason.message : "Falha de conexão com o ProAR.");
    } finally {
      window.clearTimeout(timeout);
      if(run===generation.current){
        requestAbort.current = null;
        setLoading(false);
      }
    }
  }, [restoreOfflineSnapshot]);
  useEffect(() => {
    setOnline(navigator.onLine);
    const change = () => {setOnline(navigator.onLine);if(navigator.onLine)void refresh();};
    const focus = () => { if (document.visibilityState === "visible" && navigator.onLine) void refresh(true); };
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    void refresh();
    return () => {
      generation.current++;requestAbort.current?.abort();
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [refresh]);
  // A valid browser network connection is not proof that ProAR is reachable.
  // During an outage, enforce the same scoped offline lease as after a reload.
  useEffect(()=>{
    if(!data||online&&!offlineCopy&&!syncUnavailable&&!error)return;
    const expire=()=>{
      const lease=readOfflineSnapshotLease(localStorage);
      if(!lease||lease.scope!==data.user.scope||lease.validUntil>Number(data.offlineAccessUntil||0)){
        generation.current++;requestAbort.current?.abort();requestAbort.current=null;
        setLoading(false);setOfflineNotice("");setData(null);setSelected(null);
        setError("A leitura offline expirou. Conecte para validar a sessão; seus rascunhos permanecem no aparelho.");
      }
    };
    expire();
    const timer=window.setInterval(expire,1000);
    return()=>window.clearInterval(timer);
  },[data,online,offlineCopy,syncUnavailable,error]);
  const signedIn = Boolean(data) && !loginRequired;
  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void refresh(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [refresh, signedIn]);

  const orders = data?.orders ?? EMPTY_ORDERS;
  const pendingOrders=pendingState.scope===data?.user.scope?pendingState.orders:EMPTY_ORDERS;
  const filtered = useMemo(()=>filterFieldOrders(orders,query,orderFilter,todayISO()),[orders,query,orderFilter]);
  const sortedOrders=useMemo(()=>[...filtered].sort((a,b)=>orderSort==="client"?(a.client||"").localeCompare(b.client||"","pt-BR"):orderSort==="recent"?(b.date||"").localeCompare(a.date||""):(a.date||"").localeCompare(b.date||"")),[filtered,orderSort]);
  const groupedOrders=useMemo(()=>{const groups:{label:string;orders:FieldOrder[]}[]=[];for(const order of sortedOrders.slice(0,visibleLimit)){const label=!/^\d{4}-\d{2}-\d{2}$/.test(order.date)?"Sem data":order.date===todayISO()?"Hoje":order.date>todayISO()?"Próximas":"Anteriores";let group=groups.find(g=>g.label===label);if(!group){group={label,orders:[]};groups.push(group);}group.orders.push(order);}return groups;},[sortedOrders,visibleLimit]);
  const pendingScope=data?.user.scope;
  const [pendingReadError,setPendingReadError]=useState("");
  const [pendingReadRetry,setPendingReadRetry]=useState(0);
  useEffect(()=>{
    if(!pendingScope)return;
    let cancelled=false;
    void listPendingOrderDrafts(pendingScope).then(rows=>{if(!cancelled){setPendingState({scope:pendingScope,orders:rows.map(row=>row.orderSnapshot!)});setPendingReadError("");}}).catch(()=>{if(!cancelled)setPendingReadError(pendingScope);});
    return()=>{cancelled=true;};
  },[pendingScope,selected,data?.lastReadAt,pendingReadRetry]);
  async function signOutMobile(){
    setError("");try{const response=await fetch("/api/auth",{method:"DELETE",credentials:"same-origin",cache:"no-store"});if(!response.ok)throw new Error("Não foi possível encerrar a sessão. Tente novamente com conexão.");generation.current++;requestAbort.current?.abort();requestAbort.current=null;snapshotTag.current="";setLoading(false);clearOfflineSnapshotLease(localStorage);try{clearOfflineLease(sessionStorage);}catch{}try{if(data?.user.scope)await clearOfflineSnapshot(data.user.scope);}catch{}setData(null);setSelected(null);setCompletion(null);setCatalogReceipt(undefined);setExecutionSavedFor(null);setTab("inicio");setQuery("");setOrderFilter("open");setLoginRequired(true);}catch(error){setError(error instanceof Error?error.message:"Não foi possível sair.");}
  }
  async function checkVersion(){try{const response=await fetch("/api/mobile/version",{cache:"no-store"});if(!response.ok)throw new Error();const result=await response.json();const changed=result.version!==MOBILE_RELEASE;setUpdateAvailable(changed);setVersionNotice(changed?"Nova versão disponível. Seus rascunhos permanecem neste aparelho.":"Você está usando a versão atual.");}catch{setVersionNotice("Não foi possível consultar a versão. Tente novamente com conexão.");}}
  const openOrders = useMemo(() => openFieldWorkQueue(orders,todayISO()), [orders]);
  const week=useMemo(()=>mobileWeekDates(day),[day]);
  const agendaOrders = useMemo(() => orders.filter(order => agendaMode==="week"?week.includes(order.date):order.date === day), [orders, day,agendaMode,week]);
  const current = allowedMobileOrder(orders,selected);
  const serverConnected=Boolean(data?.connected&&online&&!offlineCopy&&!syncUnavailable&&!error);
  const showOfflineNoticeImmediately=Boolean(offlineNotice&&(!serverConnected||offlineNoticeError));
  const currentAddress=usableAddress(current?.address);
  const editingOrder=Boolean(current&&data?.user.canEdit&&isOpenMobileOrder(current.status));
  const supervision=mobileSupervision(orders,todayISO());
  const fieldKpiToday=todayISO();
  const nextAppointment=useMemo(()=>{
    const now=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
    return orders.filter(order=>{
      if(/rascunho|cancelad/i.test(order.status)||!isOpenMobileOrder(order.status)||!/^\d{4}-\d{2}-\d{2}$/.test(order.date)||order.date<fieldKpiToday)return false;
      if(order.date>fieldKpiToday)return true;
      const time=String(order.time||"").slice(0,5);
      return !/^\d{2}:\d{2}$/.test(time)||time>=now;
    }).sort((a,b)=>a.date.localeCompare(b.date)||String(a.time||"").localeCompare(String(b.time||""))||a.id.localeCompare(b.id,"pt-BR"))[0]||null;
  },[orders,fieldKpiToday]);
  const fieldKpis=[
    {filter:"open",label:"Em aberto"},
    {filter:"active",label:"Em andamento"},
    ...(data?.user.manager?[{filter:"completed",label:"Concluídas"} as const]:[]),
    {filter:"overdue",label:"Atrasadas"},
  ] as const;
  function openFieldOrderFilter(filter:OrderFilter) {
    setOrderFilter(filter);setQuery("");setVisibleLimit(orderPageSize);
    if(filter==="overdue" || filter==="upcoming" || filter==="unassigned") setShowMoreOrderFilters(true);
    setSelected(null);setTab("ordens");
  }

  const firstName = data?.user.displayName?.split(" ")[0] || "equipe";
  const tabs: { id: Tab; label: string; icon: typeof Home }[] = [
    { id:"inicio", label:"Início", icon:Home },
    { id:"agenda", label:"Agenda", icon:CalendarDays },
    { id:"ordens", label:"Ordens", icon:ClipboardList },
    { id:"central", label:"Central", icon:ShieldCheck },
    { id:"acervo", label:"Acervo", icon:BookOpen },
    { id:"mais", label:"Mais", icon:Menu },
  ];
  const roleQuickLinks = /t[eé]cnico/i.test(data?.user.role||"")
    ? [{label:"Minha agenda",caption:"Horários e visitas",tab:"agenda" as Tab,icon:CalendarDays,tone:"cyan"},{label:"Ordens de serviço",caption:"Abrir e acompanhar",tab:"ordens" as Tab,icon:ClipboardList,tone:"violet"},{label:"Acervo técnico",caption:"Consultar orientações",tab:"acervo" as Tab,icon:BookOpen,tone:"emerald"}]
    : data?.user.manager
      ? [{label:"Central de pendências",caption:"Solicitações e atrasos",tab:"central" as Tab,icon:ShieldCheck,tone:"amber"},{label:"Ordens de serviço",caption:"Acompanhar equipe",tab:"ordens" as Tab,icon:ClipboardList,tone:"cyan"},{label:"Agenda",caption:"Planejar atendimentos",tab:"agenda" as Tab,icon:CalendarDays,tone:"violet"},{label:"Acervo técnico",caption:"Consultar orientações",tab:"acervo" as Tab,icon:BookOpen,tone:"emerald"}]
      : [{label:"Agenda",caption:"Horários e visitas",tab:"agenda" as Tab,icon:CalendarDays,tone:"cyan"},{label:"Ordens de serviço",caption:"Abrir e acompanhar",tab:"ordens" as Tab,icon:ClipboardList,tone:"violet"},{label:"Acervo técnico",caption:"Consultar orientações",tab:"acervo" as Tab,icon:BookOpen,tone:"emerald"}];
  return <div data-mobile-text={preferences.value.textScale} data-mobile-theme={appearance.resolved} data-proar-appearance={appearance.resolved} data-proar-accessible={sunlightMode?"true":undefined} className={`proar-ui-surface proar-ui-field ${styles.app} ${sunlightMode ? styles.sunlightMode : ""}`}>
    <div className={styles.shell}>
      <header className={styles.header} data-proar-section-header="true">
        <div className={styles.brand}><span className={styles.brandIcon}><img src="/brand/proar-mobile.svg?v=20261015" alt="" width={39} height={39}/></span><span><strong>ProAR <b>Mobile</b></strong><small>OPERAÇÃO EM CAMPO</small></span></div>
        <div className={styles.headerRight}>
          <span id="proar-header-assistant-dock" className={styles.fieldAssistantDock}/>
          <button type="button" className={styles.iconButton} aria-label={sunlightMode ? "Desativar modo sol forte" : "Ativar modo sol forte"} aria-pressed={sunlightMode} title="Modo sol forte" onClick={()=>setSunlightMode(value=>!value)}><span aria-hidden="true">☀</span></button>
          <span className={`${styles.connection} ${serverConnected ? styles.connectionOn : styles.connectionOff}`} aria-label={serverConnected ? "Conectado à internet e sincronizado" : "Sem sincronização confirmada"}>{serverConnected ? <Wifi size={14} aria-hidden="true"/> : <CloudOff size={14} aria-hidden="true"/>}<span>{serverConnected ? "Conectado" : "Sem sincronização"}</span></span>
          <button type="button" className={styles.iconButton} aria-label="Atualizar dados" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={19} className={loading ? styles.spin : ""}/></button>
        </div>
      </header>
      <main className={styles.content}>
        {showOfflineNoticeImmediately&&<p role="status" className={offlineNoticeError?styles.warning:styles.syncBanner}>{offlineCopy?"Leitura offline • ":""}{offlineNotice}</p>}
        {online && syncUnavailable && <p role="status" className={styles.warning}><AlertTriangle size={17} aria-hidden="true"/> A sincronização foi interrompida. Mostrando a última leitura enquanto o Mobile tenta reconectar.</p>}
        {!online && <div className={styles.warning}><CloudOff size={19}/>{current?"Offline: rascunho no aparelho. A conclusão depende da sincronização.":"Sem conexão. Você pode preencher o rascunho da OS neste aparelho. Você também pode deixar o envio preparado e sincronizar ao retornar a conexão. A conclusão só é confirmada pelo servidor."}</div>}
        {completion&&<div role="status" className={styles.successPanel}><h2><CheckCircle2 size={20} aria-hidden="true"/> OS concluída • {completion.orderId}</h2><p>Confirmada no servidor em {fieldDateTime(completion.completedAt)} (Brasília).</p><FieldOrderReceipt orderId={completion.orderId}/><button type="button" className={styles.secondaryAction} onClick={()=>setCompletion(null)}>Fechar confirmação</button></div>}
        {error && !loginRequired && <div role="alert" className={styles.error}>{error}<button type="button" onClick={()=>void refresh()}>Tentar novamente</button><button type="button" onClick={()=>{setData(null);setSelected(null);setLoginRequired(true);}}>Entrar com outra conta</button></div>}
        {loginRequired&&!data&&<MobileLogin onAuthenticated={refresh}/>}
        {loading && !data && <div role="status" aria-label="Carregando atendimentos" className={styles.skeletonGrid}><p>Conectando aos atendimentos reais do ProAR...</p>{[1,2,3].map(i=><div key={i} className={styles.skeletonCard} aria-hidden="true"/>)}</div>}
        {data && <>
          {pendingScope&&pendingReadError===pendingScope&&!current&&<section className={styles.pendingPanel} role="status"><p>Não foi possível conferir todos os envios locais. A lista pode estar incompleta; não repita um envio sem verificar a OS.</p><button type="button" className={styles.secondaryAction} onClick={()=>setPendingReadRetry(value=>value+1)}>Conferir envios novamente</button></section>}
          {pendingOrders.length>0&&!current&&<section className={styles.pendingPanel}><h2>{pendingOrders.length} envio(s) aguardando confirmação</h2><p>Retome cada envio para sincronizar ou consultar a confirmação, sem duplicar o registro.</p>{pendingOrders.map(order=><button key={order.id} type="button" className={styles.secondaryAction} onClick={()=>{if(allowedMobileOrder(orders,order.id)&&isOpenMobileOrder(allowedMobileOrder(orders,order.id)?.status))setSelected(order.id);else{setSelected(null);setTab("mais");}}}>Retomar envio • {order.id}</button>)}</section>}
          <details key={data.user.scope} hidden={tab==="acervo"&&!current} className={`${styles.journeyPanel} ${styles.fieldOperations}`} data-field-operations="">
            <summary><span><strong>Ponto, jornada e sincronização</strong><small>Entrada, pausa, saída e dados offline</small></span><ChevronRight size={18} aria-hidden="true"/></summary>
            <div className={styles.fieldOperationsBody}>
              <MobilePunchClock scope={data.user.scope} employeeId={data.user.employeeId} employeeName={data.user.employeeName} manager={data.user.manager}/>
              <details className={styles.journeyPanel}><summary>Acompanhamento de rota • GPS informado e visível</summary><MobileRouteControls /></details>
              {offlineNotice&&!showOfflineNoticeImmediately&&<p className={styles.syncBanner}>{offlineNotice}</p>}
              {!current&&tab!=="mais"&&<button type="button" className={styles.secondaryAction} onClick={()=>{setSelected(null);setTab("mais");}}>Central de sincronização • pacote offline e rascunhos</button>}
            </div>
          </details>
          {tab==="central"&&!current&&<div className={styles.screen}><ProarModuleTitle icon={ShieldCheck} moduleName="Central de pendências" className={styles.title}>Central de campo</ProarModuleTitle></div>}
          {tab === "central" && !current && data.user.manager && <section className={styles.detailCard}><h2>Supervisão • ordens autorizadas</h2><p>Resumo da última leitura do servidor. Envios locais aparecem separadamente e não representam a fila dos outros aparelhos.</p><div className={styles.metrics}>{Object.entries({"Em aberto":supervision.open,"Atrasadas":supervision.overdue,"Com check-in":supervision.active,"Hoje":supervision.today}).map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div><p>{pendingOrders.length} envio(s) pendente(s) neste aparelho e usuário.</p></section>}
          {tab==="acervo"&&!current&&<MobileTechnicalLibrary key={data.user.scope} scope={data.user.scope} canViewComponents={Boolean(data.user.manager||data.user.linkedEmployee&&data.user.canEdit)}/>}
          <FieldSupportPanel visible={tab === "central" && !current}/>
          {tab==="central"&&!current&&data.user.manager&&<section className={styles.detailCard}><h2>Solicitações e atrasos de atendimento</h2>{orders.filter(order=>order.requests?.some(item=>item.status==="Pendente")||order.delay).map(order=><button key={order.id} type="button" className={styles.secondaryAction} onClick={()=>setSelected(order.id)}>Revisar {order.id} • {order.delay?`Atraso ${order.delay.minutes} min`:"Solicitação pendente"}</button>)}{!orders.some(order=>order.requests?.some(item=>item.status==="Pendente")||order.delay)&&<p>Nenhuma solicitação ou atraso registrado.</p>}</section>}
          {tab==="central"&&!current&&data.user.canApprove&&<section className={styles.detailCard}><h2>Exceções de OS aguardando aprovação</h2>{orders.filter(order=>order.fieldExceptions?.some(item=>item.status==="Pendente")).map(order=><button key={order.id} type="button" className={styles.secondaryAction} onClick={()=>setSelected(order.id)}>Revisar {order.id} • {order.client}</button>)}{!orders.some(order=>order.fieldExceptions?.some(item=>item.status==="Pendente"))&&<p>Nenhuma solicitação pendente.</p>}</section>}
          {current ? <section className={`${styles.screen} ${styles.orderScreen}`}>
            <button type="button" className={styles.back} onClick={()=>{setSelected(null);setExecutionSavedFor(null);setCatalogReceipt(undefined);}}><ArrowLeft size={18}/> Voltar</button>
            <div className={styles.osIdentity}>
              <div className={styles.osTitleRow}><ProarModuleTitle icon={ClipboardList} moduleName="Ordens de serviço" className={styles.title}>{current.id}</ProarModuleTitle><span className={`${styles.status} ${statusTone(current.status)}`}>{current.status || "Sem status"}</span></div>
              <h2 className={styles.osCustomer} data-proar-client-name="">{current.client || "Cliente não informado"}</h2>
              {current.unit&&<p className={styles.osUnit}><MapPin size={15} aria-hidden="true"/> {current.unit}</p>}
              <p className={styles.osServiceSummary}>{current.service || "Atendimento técnico"}</p>{current.annualMaintenanceIncluded&&<p className={styles.osServiceSummary}>Inclusa no plano anual · sem cobrança direta</p>}<p className={styles.osTimeSummary}>{formatDate(current.date)} · {displayTime(current.time)} {current.tech&&` · ${current.tech}`}</p>
              {currentAddress&&<div className={styles.osRoute}><p>{currentAddress}</p><a className={styles.secondaryAction} href={mapApp==="waze"?`https://www.waze.com/ul?q=${encodeURIComponent(currentAddress)}&navigate=yes`:`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(currentAddress)}`} target="_blank" rel="noopener noreferrer"><MapPin size={16}/> Abrir rota</a></div>}
              <details className={styles.osDisclosure}><summary>Detalhes da OS</summary>
                <dl className={styles.detailList}>
                  <div><dt>Serviço solicitado</dt><dd>{current.service||"Não informado"}</dd></div>
                  <div><dt>Unidade</dt><dd>{current.unit || "Não informada"}</dd></div>
                  <div><dt>Técnico responsável</dt><dd>{current.tech || "Não definido"}</dd></div>
                  <div><dt>Equipamentos vinculados</dt><dd>{current.equipmentIds.length ? current.equipmentIds.map(id=>current.equipmentOptions?.find(item=>item.id===id)?.label||id).join(", ") : "Nenhum vínculo informado"}</dd></div>
                  {current.checkInAt && <div><dt>Check-in registrado</dt><dd>{fieldDateTime(current.checkInAt)} (Brasília)</dd></div>}
                  {!isOpenMobileOrder(current.status)&&<><div><dt>Diagnóstico</dt><dd>{current.diagnosis||"Não informado"}</dd></div><div><dt>Serviço executado</dt><dd>{current.executedService||"Não informado"}</dd></div></>}
                </dl>
                {currentAddress&&<label className={styles.formLabel}>Aplicativo de navegação<select value={mapApp} onChange={event=>setMapApp(event.target.value)}><option value="google">Google Maps</option><option value="waze">Waze</option></select></label>}
              </details>
              {current.customerNotes&&<div className={styles.customerAccessNote} role="note"><strong>Antes de chegar</strong>{current.customerNotes.accessNotes&&<p>{current.customerNotes.accessNotes}</p>}{current.customerNotes.contact&&<small>Contato preferido: {current.customerNotes.contact}</small>}</div>}
              {(()=>{const history=customerHistory(orders,current);return history.length?<details className={styles.osDisclosure}><summary>Últimos atendimentos deste cliente ({history.length})</summary><ul className={styles.historyList}>{history.map(item=><li key={item.id}><button type="button" onClick={()=>setSelected(item.id)}><strong>{formatDate(item.date)} • {item.service||"Atendimento"}</strong><span>{item.id}{item.unit?` • ${item.unit}`:""}{item.tech?` • ${item.tech}`:""} • {item.status||"Sem status"}</span>{(item.diagnosis||item.executedService)&&<small>{item.executedService||item.diagnosis}</small>}</button></li>)}</ul></details>:null;})()}
            </div>
            {pendingOrders.some(order=>order.id===current.id)&&<p role="status" className={styles.syncBanner}><CloudOff size={16}/> Envio pendente nesta OS. A conclusão ainda não foi confirmada no servidor.</p>}
            {!isOpenMobileOrder(current.status)&&<p className={styles.disclaimer}>OS encerrada: consulta do histórico. Os dados de execução permanecem preservados.</p>}
            {!data.user.canEdit && <p role="alert" className={styles.warning}>Seu perfil não tem permissão para alterar esta OS. Solicite a liberação ao administrador.</p>}
            {data.user.canEdit && isOpenMobileOrder(current.status) && <FieldOrderEditor key={`${current.id}:${current.fieldVersion}:${current.editToken}`} scope={data.user.scope} canApprove={data.user.canApprove} order={current} catalogReceipt={catalogReceipt?.orderId===current.id?catalogReceipt:undefined} onCatalogReceipt={setCatalogReceipt} initialStep={executionSavedFor===current.id?"conclusao":undefined} online={serverConnected} requiresJourney={/tecnico|prestador/i.test(data.user.role.normalize("NFD").replace(/[\u0300-\u036f]/g,""))} onSaved={async (result,nextStep)=>{if(nextStep==="conclusao")setExecutionSavedFor(current.id);if(result){setCompletion(result);setSelected(null);setExecutionSavedFor(null);setTab("ordens");setData(previous=>previous?{...previous,orders:previous.orders.filter(order=>order.id!==result.orderId)}:previous);}if(result){try{await removeDayOrder(data.user.scope,result.orderId);}catch{try{clearOfflineLease(sessionStorage);}catch{}}}await refresh();}}/>}

          </section> : <>
            {tab === "inicio" && <section className={styles.screen}>
              <p className={styles.eyebrow}>PAINEL OPERACIONAL</p>
              <ProarModuleTitle icon={Home} moduleName="Painel inicial" className={styles.title}>Olá, {firstName}</ProarModuleTitle>
              <p className={styles.subtitle}>Seus atendimentos em aberto conectados ao ProAR.</p>
              {data.ownerSummary&&<MobileOwnerPanel summary={data.ownerSummary} online={serverConnected} scope={data.user.scope}/>}
              <div className={styles.homeSummary} aria-label="Resumo rápido dos atendimentos">
                <button type="button" onClick={()=>openFieldOrderFilter("open")}><strong>{openOrders.length}</strong><span>OS abertas</span></button>
                <button type="button" data-priority="true" onClick={()=>openFieldOrderFilter("overdue")}><strong>{filterFieldOrders(orders,"","overdue",fieldKpiToday).length}</strong><span>Atrasadas</span></button>
              </div>
              <article className={styles.nextAppointment} aria-label="Próximo atendimento">
                <div className={styles.nextAppointmentHead}><span><CalendarDays size={15} aria-hidden="true"/> PRÓXIMO ATENDIMENTO</span>{nextAppointment&&<span className={styles.status + " " + statusTone(nextAppointment.status)}>{filterFieldOrders([nextAppointment],"","overdue",fieldKpiToday).length?"Atrasada":nextAppointment.status}</span>}</div>
                {nextAppointment ? <>
                  <strong className={styles.nextAppointmentClient} data-proar-client-name="">{nextAppointment.client||"Cliente não informado"}</strong>
                  <span className={styles.nextAppointmentService}>{nextAppointment.service||"Atendimento técnico"}</span>
                  <div className={styles.nextAppointmentMeta}><span><CalendarDays size={14} aria-hidden="true"/>{nextAppointment.date===fieldKpiToday?"Hoje":formatDate(nextAppointment.date)} · {displayTime(nextAppointment.time)}</span>{nextAppointment.unit&&<span><MapPin size={14} aria-hidden="true"/>{nextAppointment.unit}</span>}</div>
                  <button type="button" onClick={()=>setSelected(nextAppointment.id)}>Abrir atendimento <ArrowRight size={16} aria-hidden="true"/></button>
                </> : <div className={styles.nextAppointmentEmpty}><span>Nenhum atendimento futuro na sua lista.</span><button type="button" onClick={()=>setTab("agenda")}>Ver agenda <ArrowRight size={15} aria-hidden="true"/></button></div>}
              </article>
              <nav className={styles.roleQuickLinks} aria-label={`Atalhos para o perfil ${data.user.role}`}>{roleQuickLinks.map(({label,caption,tab:target,icon:Icon,tone})=><button type="button" key={target} data-tone={tone} data-proar-brand={fieldNavBrand[target as keyof typeof fieldNavBrand]??moduleBrandTone(fieldBrandModules[target])} data-proar-brand-detail onClick={()=>{setSelected(null);setTab(target);}}><span><Icon size={18} aria-hidden="true"/></span><strong>{label}<small>{caption}</small></strong><ArrowRight size={15} aria-hidden="true"/></button>)}</nav>
              <div className={`${styles.metrics} ${styles.homeKpis}`} aria-label="Indicadores das ordens de serviço">
                {fieldKpis.filter(({filter})=>filter==="active"||filter==="completed").map(({filter,label})=><button key={filter} type="button" data-proar-tone={filter==="overdue"?"amber":filter==="completed"?"emerald":filter==="active"?"violet":"cyan"} onClick={()=>openFieldOrderFilter(filter)}><strong>{filterFieldOrders(orders,"",filter,fieldKpiToday).length}</strong><span>{label}</span><ArrowRight size={15} aria-hidden="true"/></button>)}
              </div>
              <div className={styles.sectionHeading}><h2>Atendimentos em aberto</h2><button type="button" onClick={()=>setTab("agenda")}>Ver agenda <ArrowRight size={14}/></button></div>
              <p className={styles.subtitle}>Em andamento primeiro, depois atrasados e demais atendimentos.{openOrders.length>8?` Mostrando 8 de ${openOrders.length}.`:""}</p>
              {openOrders.length ? openOrders.slice(0, 8).map(order=><OrderCard key={order.id} order={order} onOpen={()=>setSelected(order.id)}/>) : <div className={styles.empty}>Nenhuma OS em aberto disponível para o seu perfil.</div>}
              <button type="button" className={styles.secondaryAction} onClick={()=>openFieldOrderFilter("open")}>Consultar todas as ordens em aberto <ArrowRight size={17}/></button>
              {(()=>{const day=dayClosingSummary(orders,fieldKpiToday);return day.total?<details className={`${styles.osDisclosure} ${styles.dayClosing}`}><summary>Resumo do dia • {day.concluded} de {day.total} concluída{day.total===1?"":"s"}</summary>{day.pending.length>0&&<p>Ainda em aberto hoje: {day.pending.join(", ")}</p>}{day.services.length>0&&<p><strong>Serviços:</strong> {day.services.map(item=>`${item.name} (${item.quantity})`).join(" • ")}</p>}{day.materials.length>0&&<p><strong>Materiais usados:</strong> {day.materials.map(item=>`${item.name} (${item.quantity})`).join(" • ")}</p>}{!day.services.length&&!day.materials.length&&<p>Nenhum serviço ou material lançado nas OS concluídas hoje.</p>}<p className={styles.subtitle}>Os km rodados ficam em Ponto e jornada › Acompanhamento de rota.</p></details>:null;})()}
              <MobileWorkQueueInsights key={data.user.scope} orders={orders} scope={data.user.scope} manager={data.user.manager} today={todayISO()} onOpen={id=>setSelected(id)} onFilter={openFieldOrderFilter}/>
            </section>}
            {tab === "agenda" && <section className={styles.screen}>
              <p className={styles.eyebrow}>PLANEJAMENTO</p><ProarModuleTitle icon={CalendarDays} moduleName="Agenda" className={styles.title}>Agenda</ProarModuleTitle>
              <p className={styles.subtitle}>Atendimentos agendados no ProAR.</p>
              <div className={styles.agendaModes}><button type="button" data-agenda-mode="day" aria-pressed={agendaMode==="day"} onClick={()=>setAgendaMode("day")}>Dia</button><button type="button" data-agenda-mode="week" aria-pressed={agendaMode==="week"} onClick={()=>setAgendaMode("week")}>Semana</button></div>{agendaMode==="week"&&<p>Semana de {formatDate(week[0]||day)} a {formatDate(week[6]||day)}</p>}
              <label className={styles.dayPicker}>Selecionar data <input type="date" value={day} onChange={event=>setDay(event.target.value)}/></label>
              <div className={styles.sectionHeading}><h2>{agendaOrders.length} atendimento(s)</h2><button type="button" onClick={()=>setDay(todayISO())}>Hoje</button></div>
              {agendaOrders.length ? agendaOrders.map(order=><OrderCard key={order.id} order={order} onOpen={()=>setSelected(order.id)}/>) : <div className={styles.empty}>Nenhum atendimento para {agendaMode==="week"?"esta semana":formatDate(day)}.</div>}
            </section>}
            {tab === "ordens" && <section className={styles.screen}>
              <p className={styles.eyebrow}>OPERAÇÃO</p><ProarModuleTitle icon={ClipboardList} moduleName="Ordens de serviço" className={styles.title}>Ordens de serviço</ProarModuleTitle>
              <div className={styles.orderStats} aria-label="Resumo de ordens">
                <span><strong>{filterFieldOrders(orders,"","open",todayISO()).length}</strong>Abertas</span>
                <span><strong>{filterFieldOrders(orders,"","active",todayISO()).length}</strong>Em andamento</span>
                <span><strong>{filterFieldOrders(orders,"","completed",todayISO()).length}</strong>Concluídas</span>
              </div>
              <label className={styles.search}><Search size={18}/><input type="search" value={query} onChange={event=>{setQuery(event.target.value);setVisibleLimit(orderPageSize);}} placeholder="Buscar OS, cliente ou equipamento" aria-label="Buscar atendimento"/></label>
              <div className={styles.filterChips} role="group" aria-label="Filtrar ordens">
                {([["today","Hoje"],["upcoming","Próximas"],["overdue","Atrasadas"],["active","Em andamento"],["open","Abertas"],...(showMoreOrderFilters?[["all","Todas"],...(data.user.manager?[["completed","Concluídas"],["cancelled","Canceladas"],["unassigned","Sem técnico"]]:[])]:[])] as [OrderFilter,string][]).map(([key,label])=><button key={key} type="button" aria-pressed={orderFilter===key} data-proar-tone={mobileOrderFilterTone[key]} onClick={()=>{setOrderFilter(key);setVisibleLimit(orderPageSize);}}>{label}<span className={styles.filterCount}>{filterFieldOrders(orders,query,key,todayISO()).length}</span></button>)}
                <button type="button" aria-expanded={showMoreOrderFilters} onClick={()=>setShowMoreOrderFilters(v=>!v)}>{showMoreOrderFilters?"Menos filtros":"Mais filtros"}</button>
              </div>
              <div className={styles.orderToolbar}><strong aria-live="polite">{Math.min(filtered.length,visibleLimit)} de {filtered.length} OS</strong><button type="button" onClick={()=>setFavoriteFilter(orderFilter)} title="Salvar filtro favorito">★ {favoriteFilter===orderFilter?"Favorito":"Salvar filtro"}</button>{favoriteFilter&&<button type="button" onClick={()=>{setOrderFilter(favoriteFilter);setVisibleLimit(orderPageSize);}}>Meu filtro</button>}<button type="button" aria-pressed={groupOrders} onClick={()=>setGroupOrders(!groupOrders)}>{groupOrders?"Lista":"Agrupar"}</button><label>Ordenar <select value={orderSort} onChange={e=>{setOrderSort(e.target.value as typeof orderSort);setVisibleLimit(orderPageSize);}}><option value="date">Mais antigas</option><option value="recent">Mais recentes</option><option value="client">Cliente</option></select></label><button type="button" aria-pressed={compactOrders} onClick={()=>setCompactOrders(!compactOrders)}>{compactOrders?"Detalhado":"Compacto"}</button></div>
              {sortedOrders.length ? (groupOrders?groupedOrders.map(group=><div key={group.label}><h2 className={styles.orderGroupTitle}>{group.label} · {group.orders.length}</h2>{group.orders.map(order=><OrderCard key={order.id} order={order} compact={compactOrders} onOpen={()=>setSelected(order.id)}/>)}</div>):sortedOrders.slice(0,visibleLimit).map(order=><OrderCard key={order.id} order={order} compact={compactOrders} onOpen={()=>setSelected(order.id)}/>)) : <div className={styles.empty}><Search size={24} aria-hidden="true"/><h3>Nenhuma OS encontrada</h3><p>Limpe a busca ou os filtros para consultar outros atendimentos.</p><button type="button" className={styles.secondaryAction} onClick={()=>{setQuery("");setOrderFilter("all");setVisibleLimit(orderPageSize);}}><RefreshCw size={15} aria-hidden="true"/> Limpar busca e filtros</button></div>}
              {filtered.length>visibleLimit&&<button className={styles.secondaryAction} type="button" onClick={()=>setVisibleLimit(limit=>limit+orderPageSize)}>Carregar mais OS ({filtered.length-visibleLimit} restantes)</button>}
            </section>}
            {tab === "mais" && <section className={styles.screen}>
              <p className={styles.eyebrow}>PERFIL E CONTROLE</p><ProarModuleTitle icon={Menu} moduleName="Configurações" className={styles.title}>Mais</ProarModuleTitle>
              <button type="button" className={styles.primaryAction} onClick={()=>setTab("acervo")}>Abrir Acervo Técnico</button>
              <section className={styles.detailCard}><h2>Leitura e preferências</h2><label className={styles.formLabel}>Tamanho do texto<select value={preferences.value.textScale} onChange={e=>preferences.update({textScale:e.target.value==="large"?"large":"normal"})}><option value="normal">Padrão</option><option value="large">Ampliado</option></select></label><p>Filtro favorito, ordenação, agrupamento e densidade são guardados neste navegador por empresa e usuário.</p>{preferences.notice&&<p role="status">{preferences.notice}</p>}</section>
              <MobileThemeControl theme={appearance.theme} onChange={appearance.changeTheme} notice={appearance.storageNotice}/>
              <MobileRecoveryPanel key={data.user.scope} data={{...data,connected:serverConnected}} scope={data.user.scope} orderIds={orders.map(o=>o.id)} readAt={data.lastReadAt} onCentral={()=>setTab("central")} onSessionExpired={()=>void refresh()} onRefreshOnline={()=>refresh()} onResume={draft=>{if(draft.orderSnapshot&&allowedMobileOrder(orders,draft.orderSnapshot.id)){setSelected(draft.orderSnapshot.id);setTab("ordens");}}}/>
              <div className={styles.profile}><div className={styles.avatar}><UserRound size={26}/></div><div><strong>{data.user.displayName}</strong><span>{data.user.role}</span></div></div>
              <div className={styles.detailCard}><h2><ShieldCheck size={20}/> Integração segura</h2><p>O aplicativo utiliza sua sessão do ProAR, respeita a empresa e mostra somente as OS permitidas para o perfil. Não há usuários ou atendimentos fictícios.</p>
              <p><strong>Sincronização:</strong> OS podem ser preparadas offline e ficam pendentes até sincronizar. Jornada, GPS, permissões e conflitos são validados no envio; checklist da frota, abastecimento e ajustes também usam fila local.</p>
              <p><strong>Última leitura:</strong> {new Date(data.lastReadAt).toLocaleString("pt-BR")}</p></div>
              <div className={styles.detailCard}><h2>Versão do aplicativo</h2><p>ProAR Mobile • {MOBILE_RELEASE}</p><button type="button" className={styles.secondaryAction} onClick={()=>void checkVersion()}>Verificar atualizações</button>{versionNotice&&<p role="status">{versionNotice}</p>}{updateAvailable&&<button type="button" className={styles.primaryAction} onClick={()=>window.location.reload()}>Carregar nova versão</button>}</div>
              <div className={styles.detailCard}><h2>Recursos de campo</h2><p>Abra a Central para consultar frota, abastecimentos, marcações operacionais e ajustes. A gestão acompanha jornadas e solicitações registradas. Localização em segundo plano exige APK Android atualizado.</p><p>Reconhecimento facial, ponto legal REP-P, OCR, IA por voz e comunicação entre aparelhos dependem das integrações específicas.</p></div>
              <button type="button" className={styles.secondaryAction} onClick={()=>void signOutMobile()}>Sair / entrar com outro usuário</button>
              <p className={styles.disclaimer}>Sair encerra o acesso offline desta sessão. Rascunhos ficam preservados por usuário no aparelho.</p>
              <Link className={styles.secondaryAction} href="/">Abrir ProAR completo <ArrowRight size={17}/></Link>
            </section>}
          </>}
        </>}
      </main>
      {!editingOrder&&<nav className={styles.bottomNav} aria-label="Navegação ProAR Mobile">
        {tabs.map(item=>{const Icon=item.icon;return <button key={item.id} type="button" aria-current={tab===item.id&&!selected?"page":undefined} className={`${styles.navItem} ${tab===item.id&&!selected?styles.navActive:""}`} onClick={()=>{setSelected(null);setTab(item.id)}}><Icon size={22}/><span>{item.label}</span></button>})}
      </nav>}
      <footer className={styles.footer}><span><Wifi size={12}/> {online ? "Rede disponível" : "Offline"}</span><span>ProAR Mobile · operação integrada</span></footer>
    </div>
  </div>;
}


