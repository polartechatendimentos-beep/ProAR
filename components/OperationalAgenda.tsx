"use client";
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {CalendarDays,ChevronLeft,ChevronRight,Plus,Search,Clock,MapPin,UserRound,AlertCircle,Maximize2,Minimize2,Sparkles,SlidersHorizontal,MessageCircle,Play,Route,Monitor,X} from "lucide-react";
import {agendaToday,agendaDates,validAgendaDate,navigateAgenda,closedAgendaOrder,filterAgendaOrders,type AgendaMode,type AgendaOrder} from "../lib/agenda-calendar";
import {orderEndTime,orderReadiness,type OrderScheduleSeed} from "../lib/order-workspace-state";
import {agendaInsights} from "../lib/agenda-insights";
import {tomorrowVisits,visitConfirmationMessage} from "../lib/commercial-opportunities";
import {agendaRouteUrl,agendaWhatsAppUrl,agendaFieldUrl} from "../lib/agenda-mobile-actions";
import styles from "./OperationalAgenda.module.css";
import {preferredAgendaMode} from "../lib/daily-usability";
import {agendaTvGroups,agendaTvIsCompleted,agendaTvService,agendaTvFreshness,type AgendaTvPeriod} from "../lib/agenda-tv";
import {planTeamAssignment} from "../lib/agenda-team-planning";
import type {FieldTechnician} from "../lib/field-service-competencies";
import {FieldManagementPanel} from "./FieldManagementPanel";
import type {FieldResource} from "../lib/field-service-management";
import {orderVisualTone,type ProarVisualTone} from "../lib/proar-visual-status";
import {QuickScheduleAssistant} from "./QuickScheduleAssistant";
import type {QuickScheduleCustomer} from "../lib/quick-schedule-matching";
const narrowQuery="(max-width: 700px)";
const narrowSnapshot=()=>window.matchMedia(narrowQuery).matches;
const subscribeNarrow=(notify:()=>void)=>{const media=window.matchMedia(narrowQuery);media.addEventListener("change",notify);return()=>media.removeEventListener("change",notify);};
const serverNarrow=()=>false;
const modes:AgendaMode[]=["Dia","Semana","Mês","Técnico","Lista"];
const label=(day:string,options:Intl.DateTimeFormatOptions={day:"2-digit",month:"short"})=>new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR",{...options,timeZone:"UTC"});

const hasAgendaTime=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value||"");
const isUnassignedTechnician=(value:string)=>{
 const normalized=(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 return !normalized||/^(a definir|nao definid[oa]|nao informad[oa]|sem tecnico|tecnico a definir|-)$/.test(normalized);
};

type AgendaServiceKind="cleaning"|"pmoc"|"installation"|"corrective"|"urgent"|"works"|"other";
const serviceTones:Record<AgendaServiceKind,ProarVisualTone>={installation:"cyan",cleaning:"emerald",corrective:"amber",pmoc:"emerald",urgent:"rose",works:"violet",other:"neutral"};
const serviceOptions:{key:AgendaServiceKind;label:string;style:string}[]=[
 {key:"installation",label:"Instalação",style:styles.legendInstallation},{key:"cleaning",label:"Higienização",style:styles.legendCleaning},
 {key:"corrective",label:"Corretiva",style:styles.legendCorrective},{key:"pmoc",label:"PMOC",style:styles.legendPmoc},
 {key:"urgent",label:"Urgência",style:styles.legendUrgent},{key:"works",label:"Obra / infraestrutura",style:styles.legendWorks},
];
function serviceKind(order:AgendaOrder):AgendaServiceKind {
 const text=[order.service,order.unit,order.address].filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
 if(/\b(urgente|urgencia|critica|sala de vacina|uti|emergencia)\b/.test(text))return "urgent";
 if(/\b(obra|infraestrutura|rede frigorigena|tubulacao)\b/.test(text))return "works";
 if(/\b(instalacao|instalar)\b/.test(text))return "installation";
 if(/\b(corretiva|defeito|nao gela|nao esta gelando|parou de funcionar|vazamento|falha)\b/.test(text))return "corrective";
 if(/\b(pmoc|plano de manutencao|manutencao preventiva)\b/.test(text))return "pmoc";
 if(/\b(higienizacao|limpeza|preventiva)\b/.test(text))return "cleaning";
 return "other";
}

export function OperationalAgenda<T extends AgendaOrder>({companyId,orders,onCreate,onSelect,onAddress,onScheduleUpdate,customers=[],technicians:staff=[],technicianProfiles=[],canContact=false,canManageField=false,fieldResources=[],tvDataStatus="pending",tvLastSync=""}:{companyId:string;orders:T[];onCreate:(seed:OrderScheduleSeed)=>void;onSelect:(order:T)=>void;onAddress?:(order:T)=>void;onScheduleUpdate?:(order:T)=>Promise<unknown>;customers?:Record<string,unknown>[];technicians?:string[];technicianProfiles?:FieldTechnician[];canContact?:boolean;canManageField?:boolean;fieldResources?:FieldResource[];tvDataStatus?:"synced"|"syncing"|"offline"|"pending";tvLastSync?:string}){
 const narrow=useSyncExternalStore(subscribeNarrow,narrowSnapshot,serverNarrow);
 const [selectedMode,setMode]=useState<AgendaMode|null>(null),[day,setDay]=useState(agendaToday),[status,setStatus]=useState("Em aberto"),[tech,setTech]=useState(""),[query,setQuery]=useState(""),[overdue,setOverdue]=useState(false);
 const mode=useMemo(()=>preferredAgendaMode(narrow,selectedMode),[narrow,selectedMode]);
 const [editing,setEditing]=useState<T|null>(null),[quick,setQuick]=useState({date:"",time:"",tech:"",duration:""}),[quickBusy,setQuickBusy]=useState(false),[quickNotice,setQuickNotice]=useState("");
 const filtersDrawer=useRef<HTMLDialogElement>(null);
 const filtersTrigger=useRef<HTMLButtonElement>(null);
 const [serviceFilter,setServiceFilter]=useState<AgendaServiceKind|"all">("all");
 const [clock,setClock]=useState<Date|null>(null);
 const agendaRef=useRef<HTMLElement|null>(null);
 const [tv,setTv]=useState(false);
 const [tvPeriod,setTvPeriod]=useState<AgendaTvPeriod>("Dia");
 const wakeLock=useRef<WakeLockSentinel|null>(null);
 const tvActive=useRef(false);
 const tvExitRef=useRef<HTMLButtonElement>(null);
 const tvButtonRef=useRef<HTMLButtonElement>(null);
 const [isFullscreen,setIsFullscreen]=useState(false),[fullscreenNotice,setFullscreenNotice]=useState(""),[dragTarget,setDragTarget]=useState("");
 useEffect(()=>{const tick=()=>setClock(new Date());tick();const timer=window.setInterval(tick,60000);return()=>window.clearInterval(timer);},[]);
 useEffect(()=>{if(!tv)return;tvExitRef.current?.focus();let disposed=false;
  const acquire=async()=>{if(document.visibilityState!=="visible"||wakeLock.current&&!wakeLock.current.released)return;try{if("wakeLock" in navigator){const lock=await navigator.wakeLock.request("screen");if(disposed||!tvActive.current)await lock.release();else wakeLock.current=lock;}}catch{/* sistema pode apagar a tela */}};
  void acquire();
  const onVisibility=()=>void acquire();
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")void leaveTv();};
  const onFullscreen=()=>{if(!document.fullscreenElement&&tvActive.current)void leaveTv();};
  window.addEventListener("keydown",onKey);document.addEventListener("fullscreenchange",onFullscreen);document.addEventListener("visibilitychange",onVisibility);
  return()=>{disposed=true;window.removeEventListener("keydown",onKey);document.removeEventListener("fullscreenchange",onFullscreen);document.removeEventListener("visibilitychange",onVisibility);const lock=wakeLock.current;wakeLock.current=null;void lock?.release().catch(()=>undefined);};
 },[tv]);
 useEffect(()=>{const sync=()=>setIsFullscreen(document.fullscreenElement===agendaRef.current);document.addEventListener("fullscreenchange",sync);return()=>document.removeEventListener("fullscreenchange",sync);},[]);
 const nowTime=clock?new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}).format(clock):"--:--";
 const today=agendaToday();
 const filtered=useMemo(()=>filterAgendaOrders(orders,{status,tech,query,today,overdueOnly:overdue}),[orders,status,tech,query,today,overdue]);
 const serviceFiltered=useMemo(()=>serviceFilter==="all"?filtered:filtered.filter(order=>serviceKind(order)===serviceFilter),[filtered,serviceFilter]);
 const dates=agendaDates(day,mode);
 const visible=mode==="Lista"?serviceFiltered:serviceFiltered.filter(order=>dates.includes(order.date));
 const technicians=[...new Set([...staff,...orders.map(order=>order.tech)].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const insights=useMemo(()=>{const bounds=mode==="Lista"?orders.map(order=>order.date).filter(validAgendaDate).sort():agendaDates(day,mode);try{return{...agendaInsights(companyId,orders,bounds[0]||today,bounds.at(-1)||today),error:""};}catch(error){return{pending:[],conflicts:[],metrics:[],missingDuration:0,timing:null,history:null,error:error instanceof Error?error.message:"Análise indisponível."};}},[companyId,orders,today,day,mode]);
 const open=orders.filter(order=>order.date&&!closedAgendaOrder(order));
 const past=open.filter(order=>order.date<today).length;
 const needsToday=insights.error?[]:open.flatMap(order=>{
  if(order.date!==today)return [];
  const missingTech=!order.employeeId?.trim()&&!order.techId?.trim()&&isUnassignedTechnician(order.tech);
  const missingTime=!hasAgendaTime(order.time);
  return missingTech||missingTime?[{order,missingTech,missingTime}]:[];
 }).sort((a,b)=>Number(a.missingTime)-Number(b.missingTime)||(a.order.time||"").localeCompare(b.order.time||"")||a.order.id.localeCompare(b.order.id));
 const renderTodayIssue=({order,missingTech,missingTime}:(typeof needsToday)[number])=><li key={order.id}>
  <div><strong>{order.id} • {currentClientName(order)}</strong><span>{missingTech&&missingTime?"Sem técnico e sem horário":missingTech?`${order.time} • Sem técnico`:"Sem horário"}</span></div>
  <button type="button" aria-label={`${onScheduleUpdate?"Corrigir programação de":"Abrir"} ${order.id}`} onClick={()=>onScheduleUpdate?startQuick(order):onSelect(order)}>{onScheduleUpdate?"Corrigir":"Abrir OS"}</button>
 </li>;
 async function toggleFullscreen(){try{if(document.fullscreenElement===agendaRef.current){await document.exitFullscreen();return;}if(!agendaRef.current?.requestFullscreen){setFullscreenNotice("Tela cheia não está disponível neste navegador.");return;}await agendaRef.current.requestFullscreen();}catch{setFullscreenNotice("Não foi possível abrir a Agenda em tela cheia.");}}
 async function enterTv(){
  if(tvActive.current)return;
  tvActive.current=true;setFullscreenNotice("");setTvPeriod("Dia");setTv(true);
  try{if(agendaRef.current?.requestFullscreen&&document.fullscreenElement!==agendaRef.current)await agendaRef.current.requestFullscreen();if(!tvActive.current&&document.fullscreenElement===agendaRef.current)await document.exitFullscreen();}catch{/* sem tela cheia: o Modo TV cobre a janela */}
 }
 async function leaveTv(){
  if(!tvActive.current)return;
  tvActive.current=false;setTv(false);
  try{if(document.fullscreenElement===agendaRef.current)await document.exitFullscreen();}catch{/* já fora da tela cheia */}
  window.requestAnimationFrame(()=>tvButtonRef.current?.focus());
 }
 function changeMode(value:AgendaMode){setMode(value);setOverdue(false);}
 function startQuick(order:T){setEditing(order);setQuick({date:order.date||"",time:hasAgendaTime(order.time)?order.time:"",tech:isUnassignedTechnician(order.tech)?"":order.tech,duration:String(order.estimatedDurationMinutes||order.durationMinutes||120)});setQuickNotice("");}
 async function saveQuick(){if(!editing||!onScheduleUpdate||quickBusy)return;setQuickBusy(true);setQuickNotice("");try{if(!validAgendaDate(quick.date)||!hasAgendaTime(quick.time)||isUnassignedTechnician(quick.tech))throw new Error("Informe data, horário e técnico para programar a OS.");const duration=Number(quick.duration);if(!Number.isInteger(duration)||duration<15||duration>480)throw new Error("Informe uma duração entre 15 e 480 minutos.");const next={...editing,date:quick.date,time:quick.time,tech:quick.tech,estimatedDurationMinutes:duration,durationMinutes:duration,status:["Rascunho","Aberta"].includes(editing.status)?"Agendada":editing.status,changeReason:"Programação ajustada pela Agenda"};const check=agendaInsights(companyId,orders.map(order=>order.id===editing.id?next:order),quick.date,quick.date);if(check.conflicts.some(pair=>pair.first.id===editing.id||pair.second.id===editing.id))throw new Error("Este horário coincide com outra OS do técnico. Escolha outro horário.");const result=await onScheduleUpdate(next);if(!result)throw new Error("Gravação sem confirmação. Confira a OS antes de repetir.");setEditing(null);setQuickNotice("✓ Programação salva no sistema.");}catch(error){setQuickNotice(error instanceof Error?error.message:"Não foi possível salvar a programação.");}finally{setQuickBusy(false);}}
 const teamPlan=useMemo(()=>editing?planTeamAssignment({companyId,staff:technicianProfiles,orders,customers,target:editing,date:quick.date,time:quick.time,durationMinutes:Number(quick.duration)}):null,[editing,companyId,technicianProfiles,orders,customers,quick.date,quick.time,quick.duration]);
 function suggestQuickTechnician(){
  if(!teamPlan?.valid){setQuickNotice("Informe data, horário e duração válidos. A OS deve ter um vínculo único e pertencer à empresa.");return;}
  if(tvDataStatus!=="synced"){setQuickNotice("Sincronize a agenda para comparar a equipe com dados atualizados.");return;}
  if(!teamPlan.qualification.service){setQuickNotice("Tipo de serviço não reconhecido. Confira o cadastro da OS.");return;}
  const best=teamPlan.candidates.find(c=>!c.conflict&&!c.uncertain);
  if(!best){setQuickNotice("Nenhum funcionário ativo com competência confirmada e agenda sem conflito ou incerteza. Revise os cadastros e horários.");return;}
  setQuick(current=>({...current,tech:best.name}));
  setQuickNotice("Sugestão: "+best.name+" • "+teamPlan.qualification.service+" • "+best.load+" min previstos no dia. Confira jornada, NRs, localização e deslocamento antes de salvar.");
 }
 function clearFilters(){setQuery("");setTech("");setStatus("Em aberto");setOverdue(false);setServiceFilter("all");}
 const contactFor=(order:T)=>{
  if(order.customerId)return customers.find(customer=>customer.id===order.customerId);
  const matches=customers.filter(customer=>customer.name===order.client);
  return matches.length===1?matches[0]:undefined;
 };
 const currentClientName=(order:T)=>{const fields=order as unknown as Record<string,unknown>;const customer=customers.find(item=>item.id&&String(item.id)===String(fields.customerId||""))||customers.find(item=>String(item.name||"")===order.client);return String(customer?.name||order.client||"Cliente não informado");};
 const isDefaultLocation=(value:unknown)=>{const label=String(value??"").trim();return !label||/^(undefined|null|n\/?a|-)$/i.test(label)||/^(unidade principal|cliente principal|endereço principal|local não informado|local de atendimento não selecionado|sala\s*\/\s*ambiente não informado|sala ou ambiente)$/i.test(label);};
 const technicianInfo=(name:string)=>{
  const normalized=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
  const missing=!normalized||/^(a definir|nao definido|nao informado|sem tecnico|tecnico a definir)$/.test(normalized);
  if(missing)return{missing:true,initials:"!",tone:"techMissing"};
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toLocaleUpperCase("pt-BR");
  if(normalized==="tiago viana")return{missing:false,initials:"TV",tone:"techBlue"};
  if(normalized==="marin")return{missing:false,initials:"MA",tone:"techPurple"};
  if(normalized==="pedro crespo")return{missing:false,initials:"PC",tone:"techTeal"};
  const tones=["techGreen","techAmber","techPurple","techBlue","techTeal"];
  const hash=[...normalized].reduce((sum,char)=>sum+char.charCodeAt(0),0);
  return{missing:false,initials,tone:tones[hash%tones.length]};
 };
 const technicianBadge=(name:string)=>{
  const info=technicianInfo(name);
  return info.missing?<span className={styles.unassigned}><AlertCircle size={12}/>Definir técnico</span>:<span className={[styles.technicianBadge,styles[info.tone as keyof typeof styles]].join(" ")}><b>{info.initials}</b>{name}</span>;
 };
 const statusInfo=(order:T)=>{
  const record=order as unknown as Record<string,unknown>,raw=String(order.status||"").trim();
  if(/cancelad/i.test(raw))return{label:raw||"Cancelada",tone:"statusCancelled"};
  if(/conclu|finaliz|encerrad|faturad/i.test(raw))return{label:"Concluída",tone:"statusCompleted"};
  if(record.checkInAt||record.startedAt||/em campo|em andamento|executando/i.test(raw))return{label:"Em andamento",tone:"statusActive"};
  if(order.date<today&&!closedAgendaOrder(order))return{label:"Atrasada",tone:"statusOverdue"};
  return{label:raw||"Agendada",tone:"statusScheduled"};
 };
 const card=(order:T,compact=false)=>{
  const kind=serviceKind(order),status=statusInfo(order),urgency=kind==="urgent";
  const categoryClass=({cleaning:styles.serviceCleaning,pmoc:styles.servicePmoc,installation:styles.serviceInstallation,corrective:styles.serviceCorrective,urgent:styles.serviceUrgent,works:styles.serviceWorks,other:styles.serviceOther} as Record<AgendaServiceKind,string>)[kind];
  const readiness=orderReadiness(order as unknown as Record<string,unknown>,contactFor(order));
  const currentClient=currentClientName(order);

  const locationAddress=[order.address,order.unit,order.room].find(value=>!isDefaultLocation(value))||"Local a definir";
  const address=String(order.address||"").trim();
  const locationContext=[...new Set([order.unit,order.sector,order.room].filter(value=>!isDefaultLocation(value)).map(value=>String(value).trim()))]
   .filter(value=>value!==currentClient&&(compact||value!==address)).join(" • ");
  const service=String(order.service||"").trim()||"Serviço não informado";
  const route=agendaRouteUrl(order.address);
  const contact=canContact?contactFor(order):undefined;
  const whatsapp=contact?agendaWhatsAppUrl(contact.whatsapp||contact.phone):null;
  const active=!closedAgendaOrder(order)&&!(/conclu|finaliz|encerrad|faturad|rascunho/i.test(order.status||""));
  const quick=!compact&&active;
  return <div key={order.id} className={styles.eventWrapper}><button className={[styles.event,categoryClass,compact?styles.compact:"",urgency?styles.urgentEvent:""].join(" ")} key={order.id} data-agenda-service={kind} data-proar-tone={serviceTones[kind]} draggable={Boolean(onScheduleUpdate)} onDragStart={event=>{event.dataTransfer.setData("text/proar-order-id",order.id);event.dataTransfer.effectAllowed="move";}} onClick={()=>onSelect(order)} aria-label={["Abrir "+order.id,currentClient,service,validAgendaDate(order.date)?label(order.date,{day:"2-digit",month:"2-digit",year:"numeric"}):"Sem data",order.time||"Horário a definir",order.tech||"Sem técnico",status.label].join(" • ")} title={"Abrir "+order.id+" — "+currentClient+" • "+service+(locationContext?" • "+locationContext:"")+(onScheduleUpdate?" • Arraste para outro dia para reagendar":"")}>
   <span className={styles.eventTime}><span className={[styles.timeChip,hasAgendaTime(order.time)?"":styles.timeMissing].filter(Boolean).join(" ")}><Clock size={12} aria-hidden="true"/>{order.time||"A definir"}{orderEndTime(order as unknown as Record<string,unknown>)?" – "+orderEndTime(order as unknown as Record<string,unknown>):""}</span><small>{order.id}</small>{!compact&&mode==="Lista"&&validAgendaDate(order.date)&&<small className={styles.mobileOrderDate}>{label(order.date)}</small>}</span>
   <span className={styles.eventIdentity}>
    <strong className={styles.eventClient}>{currentClient}</strong>
    <span className={styles.eventService}>{service}</span>
    {locationContext&&<small className={styles.eventContext}>{locationContext}</small>}
    {!compact&&(!locationContext||locationAddress===address)&&<span className={styles.eventAddress}><MapPin size={12} aria-hidden="true"/>{locationAddress}</span>}
   </span>
   <span className={styles.eventMeta}>
    <span className={styles.eventTechnician}>{technicianBadge(order.tech||"")}</span>
    <span className={[styles.eventStatus,styles[status.tone as keyof typeof styles]].join(" ")} data-proar-tone={orderVisualTone(status.label)}><i aria-hidden="true"/> {status.label}{order.appointmentConfirmation?" • "+order.appointmentConfirmation:""}</span>
    {readiness.length>0&&<span className={styles.readinessBadge} title={readiness.join(", ")}>Dados a conferir</span>}
   </span>
  </button>
  {quick&&<div className={styles.quickCardActions} aria-label={`Ações de ${order.id}`}>
   {onScheduleUpdate&&<a href={agendaFieldUrl(order.id)}><Play size={15}/>{status.tone==="statusActive"?"Retomar":"Iniciar"}</a>}
   {route?<a href={route} target="_blank" rel="noopener noreferrer"><Route size={15}/>Rota</a>:<button type="button" onClick={()=>onScheduleUpdate&&onAddress?onAddress(order):onSelect(order)}><MapPin size={15}/>{onScheduleUpdate?"Completar endereço":"Ver endereço"}</button>}
   {whatsapp&&<a href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={15}/>WhatsApp</a>}
  </div>}
  </div>;
 };
 const filterCount=[query,tech,status!=="Em aberto",overdue,serviceFilter!=="all"].filter(Boolean).length;
 const overview=<>{needsToday.length>0&&<section className={styles.todayIssues} aria-label="Pendências de programação de hoje">
   <h3><AlertCircle size={16} aria-hidden="true"/> Corrigir programação de hoje <b>{needsToday.length}</b></h3>
   <ul>{needsToday.slice(0,3).map(renderTodayIssue)}</ul>
   {needsToday.length>3&&<details><summary>Ver mais {needsToday.length-3} {needsToday.length===4?"pendência":"pendências"} de hoje</summary><ul>{needsToday.slice(3).map(renderTodayIssue)}</ul></details>}
  </section>}<div className={styles.stats}><button type="button" data-proar-tone="cyan" onClick={()=>{clearFilters();setDay(today);changeMode("Dia");}}><span>Hoje • em aberto</span><b>{open.filter(order=>order.date===today).length}</b></button><button type="button" data-proar-tone={past?"rose":"neutral"} onClick={()=>{clearFilters();setMode("Lista");setOverdue(true);}}><span><AlertCircle size={13}/> Atrasadas</span><b>{past}</b></button><div data-proar-tone="amber"><span>Sem técnico definido • em aberto</span><b>{open.filter(order=>!order.tech||/a definir|não definido/i.test(order.tech)).length}</b></div><div data-proar-tone="emerald"><span>Exibidas nesta visualização</span><b>{visible.length}</b></div></div></>;
 const filters=<><div className={styles.filters}><label className={styles.search}><Search size={16}/><input aria-label="Buscar na agenda" placeholder="Cliente, OS, serviço ou endereço" value={query} onChange={event=>setQuery(event.target.value)}/></label><label><span>Data • {label(day,{day:"2-digit",month:"2-digit",year:"numeric"})}</span><input aria-label="Data de referência" lang="pt-BR" type="date" disabled={mode==="Lista"} value={day} onChange={event=>{if(event.target.value&&agendaDates(event.target.value,"Dia").length){setDay(event.target.value);setOverdue(false);}}}/></label><label><span>Técnico</span><select aria-label="Técnico" value={tech} onChange={event=>setTech(event.target.value)}><option value="">Toda a equipe</option>{technicians.map(item=><option key={item}>{item}</option>)}</select></label><label><span>Situação</span><select aria-label="Situação" value={status} onChange={event=>setStatus(event.target.value)}>{["Em aberto","Todas","Concluídas","Canceladas"].map(item=><option key={item}>{item}</option>)}</select></label></div>
  {(query||tech||status!=="Em aberto"||overdue||serviceFilter!=="all")&&<div className={styles.activeFilters} aria-label="Filtros ativos">{query&&<button onClick={()=>setQuery("")}>Busca: {query} ×</button>}{tech&&<button onClick={()=>setTech("")}>Técnico: {tech} ×</button>}{status!=="Em aberto"&&<button onClick={()=>setStatus("Em aberto")}>Situação: {status} ×</button>}{overdue&&<button onClick={()=>setOverdue(false)}>Somente atrasadas ×</button>}{serviceFilter!=="all"&&<button onClick={()=>setServiceFilter("all")}>Serviço: {serviceOptions.find(item=>item.key===serviceFilter)?.label} ×</button>}<button onClick={clearFilters}>Limpar filtros</button></div>}</>;
 const serviceLegend=<div className={styles.serviceLegend} role="toolbar" aria-label="Filtrar agenda por tipo de serviço"><span>Serviços</span>{serviceOptions.map(option=><button key={option.key} className={[styles.legendItem,option.style].join(" ")} data-proar-tone={serviceTones[option.key]} aria-pressed={serviceFilter===option.key} onClick={()=>setServiceFilter(current=>current===option.key?"all":option.key)}><i/> {option.label}</button>)}{serviceFilter!=="all"&&<button className={styles.legendClear} onClick={()=>setServiceFilter("all")}>Limpar</button>}</div>;
 const briefing=<>{canManageField&&!insights.error&&<FieldManagementPanel companyId={companyId} orders={orders} staff={fieldResources} customers={customers.map(c=>({id:String(c.id??""),address:typeof c.address==="string"?c.address:undefined,city:typeof c.city==="string"?c.city:undefined,state:typeof c.state==="string"?c.state:undefined}))} day={day} onOpen={id=>{const row=orders.find(o=>o.id===id);if(row)onSelect(row);}}/>}{insights.error?<p role="alert">{insights.error}</p>:<div className={styles.insights}><details><summary>Programação pendente <b>{insights.pending.length}</b><span>OS em aberto sem data, horário ou técnico</span></summary><div className={styles.pendingList}>{insights.pending.slice(0,50).map(order=><div className={styles.pendingRow} key={order.id}><button onClick={()=>onSelect(order)}><strong>{order.id} • {order.client}</strong><small>{!order.date?"Data a definir":order.date.split("-").reverse().join("/")} • {order.time||"Horário a definir"} • {order.tech||"Técnico a definir"}</small></button>{onScheduleUpdate&&<button onClick={()=>startQuick(order)}>Programar</button>}</div>)}{!insights.pending.length&&<p>Nenhuma pendência de programação identificada.</p>}{insights.pending.length>50&&<p>Exibindo as primeiras 50 pendências da base carregada.</p>}</div></details><details><summary>Conflitos no período <b>{insights.conflicts.length}</b><span>Sobreposição de horário para o mesmo técnico</span></summary><p>Verificação apenas das OS com data, horário, técnico e duração estimada definidos. {insights.missingDuration} OS em aberto no período sem duração válida informada.</p><div className={styles.pendingList}>{insights.conflicts.map(pair=><article key={`${pair.first.id}:${pair.second.id}`}><button onClick={()=>onSelect(pair.first)}>{pair.first.id} • {pair.first.date.split("-").reverse().join("/")} • {pair.first.client} • {pair.first.time}</button><button onClick={()=>onSelect(pair.second)}>{pair.second.id} • {pair.second.client} • {pair.second.time}</button></article>)}{!insights.conflicts.length&&<p>Nenhum conflito detectado nos registros com programação completa.</p>}</div></details><details><summary>Resumo por técnico <b>{insights.metrics.length}</b><span>Todos os status no período exibido</span></summary><p>Contagens da base autorizada no período, sem aplicar os filtros de busca, técnico e situação. Duração é estimativa cadastrada, não tempo trabalhado.</p><div className={styles.metricsScroll}><table><thead><tr><th>Técnico</th><th>Agendadas / em aberto</th><th>Concluídas</th><th>Canceladas</th><th>Estimativa informada</th></tr></thead><tbody>{insights.metrics.map(row=><tr key={row.technicianId}><td>{row.name}</td><td>{row.scheduled}</td><td>{row.completed}</td><td>{row.cancelled}</td><td>{row.estimatedMinutes?`${Math.floor(row.estimatedMinutes/60)} h ${row.estimatedMinutes%60} min`:"Não informada"}</td></tr>)}</tbody></table></div></details>{insights.timing&&<details><summary>Duração registrada dos serviços <b>{insights.timing.measured}</b><span>Check-in e check-out das OS concluídas</span></summary><p>Recorte pela data agendada. Tempo entre os registros, não folha de ponto nem tempo produtivo confirmado.</p><div className={styles.metricsScroll}><table><tbody><tr><th>OS concluídas no período</th><td>{insights.timing.completed}</td></tr><tr><th>Com horários válidos</th><td>{insights.timing.measured}</td></tr><tr><th>Sem medição válida</th><td>{insights.timing.missing}</td></tr><tr><th>Duração média registrada</th><td>{insights.timing.averageMinutes===null?"Não disponível":insights.timing.averageMinutes+" min"}</td></tr><tr><th>Com estimativa e medição comparáveis</th><td>{insights.timing.paired}</td></tr><tr><th>Acima da duração estimada</th><td>{insights.timing.overEstimate}</td></tr></tbody></table></div><p>Não presume duração de OS sem os dois horários. Registros invertidos, futuros, sem fuso explícito ou acima de 24h ficam fora da medição.</p></details>}{insights.history&&<details><summary>Retornos corretivos em até 30 dias <b>{insights.history.returns.length}</b><span>Mesmo cliente e equipamento vinculado</span></summary><p>OS corretivas concluídas, com horários válidos, um equipamento identificado e intervalo positivo de até 30 dias após a visita anterior. Não confirma o mesmo defeito, garantia ou falha do técnico.</p><p>{insights.history.eligible} OS elegíveis no período · {insights.history.unlinked} sem vínculo único de cliente/equipamento · {insights.history.unmeasured} sem horários válidos.</p><div className={styles.pendingList}>{insights.history.returns.slice(0,50).map(row=><article key={row.current.id}><button type="button" onClick={()=>onSelect(row.current)}><b>{row.current.id} • Retorno após {row.days.toLocaleString("pt-BR")} dia(s)</b></button><button type="button" onClick={()=>onSelect(row.previous)}>Consultar OS anterior: {row.previous.id}</button></article>)}{!insights.history.returns.length&&<p>Nenhum retorno elegível encontrado na base carregada.</p>}{insights.history.returns.length>50&&<p>Exibindo os primeiros 50 retornos.</p>}</div></details>}{insights.history&&<details><summary>Referências de duração por serviço<span>Histórico móvel de 90 dias</span></summary><p>Dados carregados, de {insights.history.historyStart.split("-").reverse().join("/")} até {insights.history.today.split("-").reverse().join("/")}. OS concluídas por tipo cadastrado e medição válida. Mínimo de cinco medições por tipo. Não altera a duração da OS automaticamente.</p><div className={styles.metricsScroll}><table><thead><tr><th>Tipo</th><th>Medições / OS</th><th>Mediana</th><th>Referência de planejamento (P75)</th></tr></thead><tbody>{insights.history.estimates.map(row=><tr key={row.type}><td>{row.type}</td><td>{row.measured} / {row.completed}</td><td>{row.medianMinutes===null?"Amostra insuficiente":row.medianMinutes+" min"}</td><td>{row.planningMinutes===null?"—":row.planningMinutes+" min"}</td></tr>)}</tbody></table></div><p>{insights.history.unclassified} OS concluídas sem tipo reconhecido no histórico. P75 é o valor que cobre pelo menos 75% das medições observadas, arredondado para cima em múltiplos de cinco minutos; não é garantia de duração futura.</p></details>}</div>}</>;
 const tomorrowConfirm=canContact&&(()=>{const list=tomorrowVisits(orders as unknown as Record<string,unknown>[],today);if(!list.length)return null;return <details className={styles.tomorrowConfirm} data-proar-brand="violeta" data-proar-brand-detail><summary><b>Confirmar visitas de amanhã</b> <small>{list.length} atendimento{list.length===1?"":"s"} • envie a confirmação pelo WhatsApp</small></summary><ul>{list.map(item=>{const order=item as unknown as T;const contact=contactFor(order);const phone=String(contact?.whatsapp||contact?.phone||"").replace(/\D/g,"");return <li key={order.id}><span><b>{order.time&&!/definir/i.test(String(order.time))?String(order.time):"Horário a definir"} • {order.client}</b><small>{String(order.service||"")}{order.tech?` • ${String(order.tech)}`:""}</small></span>{phone.length>=10?<a className="outline-btn compact" href={`https://wa.me/55${phone.replace(/^55/,"")}?text=${encodeURIComponent(visitConfirmationMessage(item))}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>:<small>Sem WhatsApp no cadastro</small>}</li>;})}</ul></details>;})();
 const tomorrowCount=canContact?tomorrowVisits(orders as unknown as Record<string,unknown>[],today).length:0;
 const todayOpen=open.filter(order=>order.date===today).length;
 const unassignedOpen=open.filter(order=>!order.tech||/a definir|não definido/i.test(order.tech)).length;
 const {orders:tvOrders,groups:tvGroups}=tv?agendaTvGroups(orders,today,tvPeriod,companyId):{orders:[],groups:[]};
 const freshness=agendaTvFreshness(tvDataStatus,tvLastSync,clock?.getTime()??Number.NaN);
 const tvCard=(order:T)=>{const status=statusInfo(order),kind=serviceKind(order),end=orderEndTime(order as unknown as Record<string,unknown>);return <article key={order.id} className={[styles.tvCard,agendaTvIsCompleted(order.status)?styles.tvDone:""].filter(Boolean).join(" ")} data-agenda-service={kind} data-proar-tone={serviceTones[kind]}>
  <span className={[styles.tvTime,hasAgendaTime(order.time)?"":styles.timeMissing].filter(Boolean).join(" ")}>{hasAgendaTime(order.time)?order.time:"A definir"}{hasAgendaTime(order.time)&&end?<small> – {end}</small>:null}</span>
  <div className={styles.tvBody}>{tvPeriod==="Semana"&&<small>{label(order.date,{weekday:"short",day:"2-digit",month:"2-digit"})}</small>}<strong>{currentClientName(order)}</strong><span>{agendaTvService(order)}</span></div>
  <span className={[styles.eventStatus,styles[status.tone as keyof typeof styles]].join(" ")} data-proar-tone={orderVisualTone(status.label)}><i aria-hidden="true"/> {status.label}</span>
 </article>;};
 if(tv)return <section ref={agendaRef} className={[styles.agenda,styles.tvMode].join(" ")} aria-label="Agenda em Modo TV">
  <header className={styles.tvHeader}><div><span className={styles.kicker}><CalendarDays size={18} aria-hidden="true"/> {tvPeriod==="Dia"?"AGENDA DE HOJE":"AGENDA DA SEMANA"}</span><h2>{tvPeriod==="Dia"?label(today,{weekday:"long",day:"numeric",month:"long"}):`${label(agendaDates(today,"Semana")[0])} – ${label(agendaDates(today,"Semana")[6])}`}</h2></div><strong className={styles.tvClock} aria-label={"Agora "+nowTime}>{nowTime}</strong><div className={styles.tvSummary}><span>{tvOrders.filter(order=>!agendaTvIsCompleted(order.status)).length} em aberto</span><span>{tvOrders.filter(order=>agendaTvIsCompleted(order.status)).length} concluído(s)</span></div><div className={styles.tvControls} role="group" aria-label="Período do Modo TV">{(["Dia","Semana"] as const).map(period=><button key={period} type="button" data-agenda-view={period} aria-pressed={tvPeriod===period} onClick={()=>setTvPeriod(period)}>{period}</button>)}</div><button type="button" ref={tvExitRef} className={styles.tvExit} onClick={()=>void leaveTv()}><X size={18} aria-hidden="true"/>Sair do Modo TV</button></header>
  {tvGroups.length?<div className={styles.tvColumns}>{tvGroups.map(group=><section key={group.name||"sem-tecnico"} className={styles.tvColumn}><h3>{group.name?<span className={[styles.technicianBadge,styles[technicianInfo(group.name).tone as keyof typeof styles]].join(" ")}><b>{technicianInfo(group.name).initials}</b>{group.name}</span>:<span className={styles.unassigned}><AlertCircle size={16}/>Sem técnico</span>}<small>{group.list.length}</small></h3>{group.list.map(tvCard)}</section>)}</div>:<div className={styles.empty}><CalendarDays size={40}/><h3>{freshness.stale?"Agenda aguardando leitura atualizada":tvPeriod==="Dia"?"Nenhum atendimento para hoje":"Nenhum atendimento nesta semana"}</h3></div>}
  <p className={styles.tvFoot} role="status" data-stale={freshness.stale}>{freshness.status} • Última sincronização: {freshness.label} • Horário de Brasília • Esc para sair</p>
 </section>;
 return <section ref={agendaRef} className={styles.agenda} aria-label="Agenda operacional">
  <header className={styles.hero}><div className={styles.heroTitle}><span className={styles.kicker} data-proar-brand="turquesa-claro" data-proar-brand-detail><CalendarDays size={14} aria-hidden="true"/> PROGRAMAÇÃO DOS ATENDIMENTOS</span></div><div className={styles.heroActions} role="group" aria-label="Ações da Agenda"><button className={styles.primary} onClick={()=>onCreate({date:day,tech:tech||undefined})}><Plus size={16}/>Agendar serviço</button><a className={["agenda-quick-link",styles.quickLink].join(" ")} href="#agenda-rapida"><MessageCircle size={15} aria-hidden="true"/>Por voz ou texto</a>{!narrow&&<button className={styles.tvButton} ref={tvButtonRef} onClick={()=>void enterTv()} title="Agenda diária ou semanal em tela cheia, para TV ou monitor"><Monitor size={16} aria-hidden="true"/><span>Modo TV</span></button>}<button className={styles.fullscreenButton} onClick={()=>{setFullscreenNotice("");void toggleFullscreen();}} aria-label={isFullscreen?"Sair da tela cheia":"Abrir Agenda em tela cheia"} title={isFullscreen?"Sair da tela cheia (Esc)":"Abrir Agenda em tela cheia"}>{isFullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{isFullscreen?"Sair da tela cheia":"Tela cheia"}</span></button></div></header>
  {narrow&&tomorrowConfirm}
  {fullscreenNotice&&<p className={styles.fullscreenNotice} role="status">{fullscreenNotice}</p>}
  <div className={styles.toolbar}><div className={styles.navigation}><button disabled={mode==="Lista"} aria-label="Período anterior" onClick={()=>setDay(navigateAgenda(day,mode,-1))}><ChevronLeft size={18}/></button><button onClick={()=>{setDay(today);setOverdue(false);if(mode==="Lista")changeMode("Dia");}}>Hoje</button><button disabled={mode==="Lista"} aria-label="Próximo período" onClick={()=>setDay(navigateAgenda(day,mode,1))}><ChevronRight size={18}/></button><strong>{mode==="Lista"?(overdue?"Atendimentos atrasados":"Todos os agendamentos filtrados"):mode==="Mês"?label(day,{month:"long",year:"numeric"}):mode==="Dia"?label(day,{weekday:"long",day:"2-digit",month:"long"}):`${label(dates[0])} — ${label(dates[6],{day:"2-digit",month:"short",year:"numeric"})}`}</strong></div><div className={styles.modes} role="group" aria-label="Visualização da agenda">{modes.map(item=><button key={item} data-agenda-view={item} aria-pressed={mode===item} onClick={()=>changeMode(item)}>{item}</button>)}</div></div>
  {narrow?<div className={styles.mobileFilterBar}><button type="button" ref={filtersTrigger} onClick={()=>filtersDrawer.current?.showModal()}><SlidersHorizontal size={16}/>Filtros{filterCount?` (${filterCount})`:""}</button>{filterCount>0&&<button type="button" className={styles.clearQuickFilters} onClick={clearFilters}>Limpar filtros</button>}<button type="button" className={styles.primary} onClick={()=>onCreate({date:day,tech:tech||undefined})}><Plus size={16}/> Agendar</button></div>:filters}
  {narrow&&<dialog className={styles.filterDrawer} ref={filtersDrawer} aria-label="Filtros da Agenda" onClose={()=>filtersTrigger.current?.focus()}>
   <header><h3>Filtros da Agenda</h3><button type="button" onClick={()=>filtersDrawer.current?.close()}>Fechar</button></header>
   {filters}{serviceLegend}
   <footer><button type="button" onClick={clearFilters}>Limpar</button><button type="button" className={styles.primary} onClick={()=>filtersDrawer.current?.close()}>Ver atendimentos</button></footer>
  </dialog>}
  {!narrow&&<details className={styles.management}>
   <summary><span className={styles.managementTitle}><SlidersHorizontal size={14} aria-hidden="true"/>Indicadores e gestão</span><span className={styles.managementChips}><span data-proar-tone="cyan">Hoje <b>{todayOpen}</b></span><span data-proar-tone={past?"rose":"neutral"}>Atrasadas <b>{past}</b></span><span data-proar-tone={unassignedOpen?"amber":"neutral"}>Sem técnico <b>{unassignedOpen}</b></span><span data-proar-tone="emerald">Exibidas <b>{visible.length}</b></span>{needsToday.length>0&&<span data-proar-tone="rose">Corrigir hoje <b>{needsToday.length}</b></span>}{tomorrowCount>0&&<span data-proar-tone="violet">Confirmar amanhã <b>{tomorrowCount}</b></span>}</span><span className={styles.managementHint}><span className={styles.managementShow}>Mostrar</span><span className={styles.managementHide}>Recolher</span></span></summary>
   {tomorrowConfirm}{overview}{briefing}
   <p className={styles.hint}>Horário de Brasília • Clique para abrir a OS ou arraste um atendimento para outro dia. O reagendamento só é salvo após sua confirmação.</p>
  </details>}
  {quickNotice&&!editing&&<p role="status">{quickNotice}</p>}
  {!narrow&&mode!=="Dia"&&serviceLegend}
  <div className={mode==="Dia"&&!narrow?styles.premiumDayLayout:undefined}>
  {mode==="Dia"&&!narrow&&<aside className={styles.premiumCalendar} aria-label="Calendário de navegação"><header><button type="button" aria-label="Mês anterior" onClick={()=>setDay(navigateAgenda(day,"Mês",-1))}><ChevronLeft size={16}/></button><strong>{label(day,{month:"long",year:"numeric"})}</strong><button type="button" aria-label="Próximo mês" onClick={()=>setDay(navigateAgenda(day,"Mês",1))}><ChevronRight size={16}/></button></header><div className={styles.premiumMonthGrid}>{agendaDates(day,"Mês").slice(0,7).map(date=><span key={"weekday-"+date}>{label(date,{weekday:"short"}).replace(".","")}</span>)}{agendaDates(day,"Mês").map(date=><button type="button" key={date} data-outside={date.slice(0,7)!==day.slice(0,7)} aria-pressed={date===day} aria-current={date===today?"date":undefined} aria-label={label(date,{day:"numeric",month:"long",year:"numeric"})} onClick={()=>{setDay(date);setOverdue(false);}}>{label(date,{day:"numeric"})}{serviceFiltered.some(order=>order.date===date)&&<i aria-hidden="true"/>}</button>)}</div><h3><SlidersHorizontal size={15}/> Tipos de serviço</h3>{serviceLegend}</aside>}
  <div className={mode==="Dia"&&!narrow?styles.premiumDayContent:undefined}>{mode==="Dia"&&!narrow&&<header className={styles.premiumDayHeading}><h3>{label(day,{weekday:"long",day:"numeric",month:"long"})}</h3><span>{visible.length} atendimento(s)</span></header>}
  {(mode==="Semana"||mode==="Mês")?<div className={styles.calendarScroll}><div className={mode==="Mês"?styles.month:styles.week}>{dates.map(date=>{const daily=visible.filter(order=>order.date===date);return <section key={date} className={`${styles.day} ${date===today?styles.today:""} ${mode==="Mês"&&date.slice(0,7)!==day.slice(0,7)?styles.outside:""} ${dragTarget===date?styles.dropTarget:""}`} onDragEnter={event=>{if(onScheduleUpdate&&event.dataTransfer.types.includes("text/proar-order-id"))setDragTarget(date);}} onDragOver={event=>{if(onScheduleUpdate){event.preventDefault();event.dataTransfer.dropEffect="move";}}} onDragLeave={()=>setDragTarget("")} onDrop={event=>{if(!onScheduleUpdate)return;event.preventDefault();setDragTarget("");const id=event.dataTransfer.getData("text/proar-order-id");const order=orders.find(item=>item.id===id);if(order){startQuick(order);setQuick(current=>({...current,date}));setQuickNotice("Data alterada para "+date.split("-").reverse().join("/")+". Confira horário e técnico antes de salvar.");}}}><button className={styles.dayTitle} aria-current={date===today?"date":undefined} onClick={()=>{setDay(date);changeMode("Dia");}}><span>{label(date,{weekday:"short"})}</span><b>{label(date,{day:"2-digit"})}</b><small>{daily.length} serviço(s)</small></button>{date===today&&<div className={styles.nowMarker}><i/><span>Agora • {nowTime}</span></div>}{(mode==="Mês"?daily.slice(0,2):daily).map(order=>card(order,true))}{mode==="Mês"&&daily.length>2&&<button className={styles.more} onClick={()=>{setDay(date);changeMode("Dia");}}>+{daily.length-2} atendimentos</button>}{!daily.length&&<span className={styles.free}>{filterCount?"Nenhum neste filtro":"Sem agendamentos no recorte"}</span>}{mode==="Semana"&&!daily.length&&!filterCount&&<button type="button" className={styles.quickDayAdd} aria-label={`Agendar serviço para ${label(date,{day:"numeric",month:"long"})}`} onClick={()=>onCreate({date,tech:tech||undefined})}><Plus size={13}/>Agendar</button>}</section>;})}</div></div>:mode==="Técnico"?<div className={styles.technicians}>{[...new Set(visible.map(order=>order.tech||"Técnico a definir"))].map(name=><section key={name}><h3><UserRound size={16}/>{name}<small>{visible.filter(order=>(order.tech||"Técnico a definir")===name).length}</small></h3>{visible.filter(order=>(order.tech||"Técnico a definir")===name).map(order=><div key={order.id}><small>{label(order.date,{weekday:"short",day:"2-digit",month:"short"})}</small>{card(order)}</div>)}</section>)}</div>:<div className={styles.list}>{visible.map(order=><article key={order.id}><div className={styles.dateBadge}><b>{label(order.date,{day:"2-digit"})}</b><span>{label(order.date,{month:"short"})}</span></div>{card(order)}</article>)}</div>}
  {!visible.length&&<div className={`${styles.empty} ${styles.emptyAgenda}`}><CalendarDays size={24}/><h3>Nenhum atendimento neste filtro</h3><p>{filterCount?"Há filtros ativos. Limpe-os para consultar todos os atendimentos.":"Escolha outro período ou prepare um novo atendimento. A disponibilidade será conferida na revisão."}</p><div className={styles.emptyActions}>{filterCount>0&&<button type="button" onClick={clearFilters}>Limpar filtros</button>}<button type="button" className={styles.primary} onClick={()=>onCreate({date:day,tech:tech||undefined})}><Plus size={15}/> Agendar serviço</button><button type="button" onClick={()=>{clearFilters();setMode("Lista");}}>Ver todas as OS em aberto</button></div></div>}
  </div></div>
  {narrow&&<details className={styles.mobileOverview}><summary>Resumo da Agenda{needsToday.length?` • ${needsToday.length} pendência(s) hoje`:""}</summary>{overview}{briefing}</details>}
  <div id="agenda-rapida" className="agenda-quick-section"><QuickScheduleAssistant referenceDate={mode==="Lista"?undefined:day} customers={customers as unknown as QuickScheduleCustomer[]} technicians={technicians} onCreate={onCreate} existingOrder={requestKey=>{const found=orders.find(order=>order.creationRequestId===requestKey);return found?{id:found.id,open:()=>onSelect(found)}:undefined;}}/></div>
  {editing&&typeof document!=="undefined"&&createPortal(<div className={styles.quickLayer} role="dialog" aria-modal="true" aria-label={`Programar ${editing.id}`}><section className={styles.quickPanel}><header><div><span>PROGRAMAÇÃO RÁPIDA</span><h3>{editing.id} • {editing.client}</h3></div><button disabled={quickBusy} onClick={()=>setEditing(null)} aria-label="Fechar programação">×</button></header><p>{editing.service}</p><form onSubmit={event=>{event.preventDefault();void saveQuick();}}><label>Data<input required disabled={quickBusy} type="date" value={quick.date} onChange={event=>{setQuick({...quick,date:event.target.value});setQuickNotice("");}}/></label><label>Horário<input required disabled={quickBusy} type="time" value={quick.time} onChange={event=>{setQuick({...quick,time:event.target.value});setQuickNotice("");}}/></label><label>Técnico<select required disabled={quickBusy} value={quick.tech} onChange={event=>{setQuick({...quick,tech:event.target.value});setQuickNotice("");}}><option value="">Selecione o responsável</option>{technicians.filter(name=>!isUnassignedTechnician(name)).map(name=><option key={name}>{name}</option>)}</select></label><div className={styles.suggestionRow}><button type="button" disabled={quickBusy||!technicianProfiles.length} onClick={suggestQuickTechnician}><Sparkles size={14}/>Sugerir técnico</button><small>Considera competência registrada, funcionário ativo, agenda e cidade confirmada. Sem confirmação cadastral, não recomenda.</small></div><label>Duração em minutos<input required disabled={quickBusy} type="number" min={15} max={480} value={quick.duration} onChange={event=>{setQuick({...quick,duration:event.target.value});setQuickNotice("");}}/></label>{teamPlan?.valid&&<details><summary>Comparar equipe • {teamPlan.candidates.length} técnico(s)</summary><p>Cidade confirmada da OS: {teamPlan.region||"Não confirmada"}. A prioridade entre os técnicos sem conflito considera cidade/UF de visitas vizinhas com endereço idêntico ao cadastro do cliente. {teamPlan.unassigned>0?"Há "+teamPlan.unassigned+" OS sem técnico no recorte. ":""}Intervalo entre serviços não é tempo de viagem: consulte o trajeto. Nenhuma jornada ou deslocamento foi presumido.</p>{tvDataStatus!=="synced"&&<p role="status">Base não sincronizada; não use a análise como disponibilidade atual.</p>}{teamPlan.candidates.slice(0,20).map(candidate=><article key={candidate.id}><b>{candidate.name}</b><p>{candidate.conflict?"Conflito de horário":candidate.uncertain?"Dados de agenda a conferir":"Sem conflito nos registros completos"} • {candidate.load} min previstos • {candidate.sameArea} visita(s) vizinha(s) na mesma cidade/UF</p>{candidate.previous&&<small>Antes: {candidate.previous.id} · {candidate.previous.region||"Cidade não confirmada"} · {candidate.previous.gapMinutes} min de intervalo<br/></small>}{candidate.next&&<small>Depois: {candidate.next.id} · {candidate.next.region||"Cidade não confirmada"} · {candidate.next.gapMinutes} min de intervalo</small>}</article>)}{!teamPlan.candidates.length&&<p>Nenhum técnico ativo com competência e identidade confirmadas.</p>}</details>}<p>Confira endereço, deslocamento, contato e habilitação na OS antes de confirmar a visita.</p>{quickNotice&&<p role="alert">{quickNotice}</p>}<footer><button type="button" disabled={quickBusy} onClick={()=>setEditing(null)}>Cancelar</button><button className={styles.primary} disabled={quickBusy}>{quickBusy?"Salvando…":"Salvar programação"}</button></footer></form></section></div>,document.body)}
 </section>;
}
