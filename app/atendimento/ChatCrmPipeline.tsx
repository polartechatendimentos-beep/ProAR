"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import styles from "./workspace.module.css";
import {SellerCommercialReport} from "./SellerCommercialReport";
import {CrmConversionReport} from "./CrmConversionReport";
import {postSaleCandidates} from "../../lib/chatdesk-post-sale";
import {maintenanceReview} from "../../lib/chatdesk-maintenance-review";
import {agendaToday} from "../../lib/agenda-calendar";
import {reactivationCandidates} from "../../lib/chatdesk-reactivation";
import {loyaltyReview} from "../../lib/chatdesk-loyalty-review";
import {journeyPreview,type JourneyKind} from "../../lib/chatdesk-journey-preview";
import {filterJourneyCandidates} from "../../lib/chatdesk-journey-conditions";
import {journeyPlan} from "../../lib/chatdesk-journey-plan";
import {journeyPreferences} from "../../lib/chatdesk-journey-preferences";
import {boundedCrmSearch,isEligibleCrmRecovery,matchesCrmPipelineFilter,sortCrmOpportunities,summarizeCrmItems,type CrmSort} from "../../lib/chatdesk-crm-pipeline-summary";

type Item={key:string;phone:string;customerId?:string|null;customerName?:string;service?:string;stage:string;source?:string;value?:number;history?:Array<{id:string;date:string;service:string;status:string;unit:string;equipment:string;pmocDue:string}>;followUpOverdue?:boolean;budgetId?:string;orderId?:string;orderStatus?:string;nextAction?:string;canDraft?:boolean;canConvert?:boolean;postSaleReviewAllowed?:boolean;originVerified?:boolean;accountLabel?:string;leadScore?:number;leadReasons?:string[];evidenceStage?:string;followUpHours?:number;lossEvidence?:{kind:"staff"|"client";label:string}};
type Board={reportAllowed?:boolean;items:Item[];capabilities:{draft:boolean;convert:boolean;source:boolean};hasMore?:boolean;nextOffset?:number;companyId?:string};
type Confirmation={item:Item;action:"draft"|"convert"};
const stageLabels:Record<string,string>={contact:"Novo contato",qualified:"Qualificação",draft:"Orçamento em rascunho",sent:"Orçamento enviado",approved:"Orçamento aprovado",converted:"OS aberta",scheduled:"OS agendada",executing:"OS em execução",completed:"OS concluída",invoiced:"OS faturada",paid:"OS paga",closed:"Encerrado"};
const knownStages=Object.keys(stageLabels);
const leadSources=["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"];
function displayStage(item:Item){return item.evidenceStage||item.stage;}
function stageTone(stage:string){
 if(["approved","completed","invoiced","paid"].includes(stage))return "green";
 if(["draft","converted","scheduled"].includes(stage))return "purple";
 if(stage==="sent")return "amber";
 if(stage==="executing")return "cyan";
 if(stage==="contact"||stage==="qualified")return "blue";
 return "slate";
}


export function ChatCrmPipeline({companyId,onOpenConversation,onOpenFollowUp,children}:{companyId:string;onOpenConversation:(phone:string)=>void;onOpenFollowUp?:(phone:string,draft?:{due:string;note:string;time?:string})=>void;children?:ReactNode}){
 const [board,setBoard]=useState<Board|null>(null);
 const [boardLayout,setBoardLayout]=useState<"board"|"list">("board");
 const [opportunitySort,setOpportunitySort]=useState<CrmSort>("returns");
 const [workspaceView,setWorkspaceView]=useState<"funil"|"carteira"|"jornadas"|"relatorios">("funil");
 const [error,setError]=useState("");
 const [operationError,setOperationError]=useState("");
 const [status,setStatus]=useState("");
 const [busy,setBusy]=useState(false);
 const [sourceBusy,setSourceBusy]=useState("");
 const [search,setSearch]=useState("");
 const [sourceFilter,setSourceFilter]=useState("Todas");
 const [recoveryOnly,setRecoveryOnly]=useState(false);
 const [pipelineSummary,setPipelineSummary]=useState<{scope:{channel:"principal";accountNumber:string|null};summary:{total:number;active:number;sent:number;completed:number;valueCents:number;complete:boolean;visibleChats:number}}|null>(null);
 const [summaryState,setSummaryState]=useState<"loading"|"ready"|"unavailable">("loading");
 const [summaryKey,setSummaryKey]=useState("");
 const effectiveSearch=boundedCrmSearch(search);
 const requestedSummaryKey=JSON.stringify([companyId,effectiveSearch,sourceFilter,recoveryOnly]);
 const [hygieneDays,setHygieneDays]=useState(180);
 const [inactiveDays,setInactiveDays]=useState(365);
 const [journey,setJourney]=useState<JourneyKind|"all">("all");
 const [journeySource,setJourneySource]=useState("");
 const [journeyDelay,setJourneyDelay]=useState(1);
 const [journeyTime,setJourneyTime]=useState("09:00");
 const [dailyLimit,setDailyLimit]=useState(20);
 const [businessDays,setBusinessDays]=useState(true);
 const [excludedDates,setExcludedDates]=useState<string[]>([]);
 const [excludedDate,setExcludedDate]=useState("");
 const preferenceKey="proar:journey-planning:v1:"+companyId;
 const [preferenceStatus,setPreferenceStatus]=useState("");
 useEffect(()=>{try{const raw=localStorage.getItem(preferenceKey);const p=journeyPreferences(raw?JSON.parse(raw):null);setJourneyDelay(p.delay);setJourneyTime(p.time);setDailyLimit(p.dailyLimit);setBusinessDays(p.businessDays);setExcludedDates(p.excludedDates);}catch{setPreferenceStatus("Não foi possível ler as preferências locais.");}},[preferenceKey]);
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let active=true,controller:AbortController|null=null;
  const query=new URLSearchParams({report:"pipeline",search:effectiveSearch,source:sourceFilter,recovery:recoveryOnly?"1":"0"});
  async function load(){
   if(controller)return;controller=new AbortController();
   const timeout=window.setTimeout(()=>controller?.abort(),8000);
   try{
    const response=await fetch("/api/atendimento/crm?"+query.toString(),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
    const data=await response.json();
    if(!response.ok||data.companyId!==companyId||data.scope?.channel!=="principal"||typeof data.summary?.complete!=="boolean"||![data.summary.total,data.summary.active,data.summary.sent,data.summary.completed,data.summary.valueCents,data.summary.visibleChats].every(Number.isFinite))throw new Error("Indicadores indisponíveis.");
    if(active){setPipelineSummary(data);setSummaryKey(requestedSummaryKey);setSummaryState("ready");}
   }catch{if(active){setPipelineSummary(null);setSummaryKey(requestedSummaryKey);setSummaryState("unavailable");}}
   finally{window.clearTimeout(timeout);controller=null;}
  }
  setPipelineSummary(null);setSummaryKey(requestedSummaryKey);setSummaryState("loading");
  const initial=window.setTimeout(()=>void load(),350);
  const timer=window.setInterval(()=>{if(!document.hidden)void load();},60000);
  return()=>{active=false;window.clearTimeout(initial);window.clearInterval(timer);controller?.abort();};
 },[companyId,effectiveSearch,sourceFilter,recoveryOnly,refresh,requestedSummaryKey]);

 const [offsets,setOffsets]=useState([0]);
 const [denied,setDenied]=useState(false);
 const [readStale,setReadStale]=useState(false);
 const offset=offsets.at(-1)??0;
 const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
 const locked=useRef(false);
 const sourceLocked=useRef(false);
 const readRequest=useRef<AbortController|null>(null);
 const writeRequest=useRef<AbortController|null>(null);
 const live=useRef(true);
 useEffect(()=>{live.current=true;return ()=>{live.current=false;writeRequest.current?.abort();};},[]);
 useEffect(()=>{
  if(busy||sourceBusy)return;
  let active=true;
  async function read(){
   if(readRequest.current)return;
   const abort=new AbortController();readRequest.current=abort;
   let timedOut=false;
   const timeout=window.setTimeout(()=>{timedOut=true;abort.abort();},8000);
   try{
    const response=await fetch("/api/atendimento/crm?offset="+String(offset),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal});
    if(!active)return;
    if(abort.signal.aborted){if(timedOut)throw new Error("Tempo esgotado.");return;}
    if(response.status===401||response.status===403){
     setDenied(true);setBoard(null);setPipelineSummary(null);setConfirmation(null);
     throw new Error("Seu acesso ao funil não pôde ser confirmado. Atualize o Atendimento.");
    }
    const data=await response.json().catch(()=>null);
    if(!active)return;
    if(abort.signal.aborted){if(timedOut)throw new Error("Tempo esgotado.");return;}
    if(!response.ok)throw new Error(typeof data?.error==="string"?data.error:"Não foi possível carregar o funil.");
    if(data?.companyId!==companyId){setDenied(true);setBoard(null);setPipelineSummary(null);setConfirmation(null);throw new Error("A empresa ou sessão não pôde ser confirmada. Atualize o Atendimento.");}
    if(!Array.isArray(data.items)||!data.items.every((item:Item)=>item&&typeof item.key==="string"&&typeof item.phone==="string"&&typeof item.stage==="string")||!data.capabilities||!["draft","convert","source"].every(key=>typeof data.capabilities[key]==="boolean")||typeof data.hasMore!=="boolean"||!Number.isSafeInteger(data.nextOffset)||(data.hasMore&&data.nextOffset<=offset))throw new Error("A resposta do funil está incompleta. Tente novamente.");
    setDenied(false);setReadStale(false);setBoard(data);setError("");
    setConfirmation(previous=>{
     if(!previous)return null;
     const item=(data.items as Item[]).find(entry=>entry.key===previous.item.key&&entry.phone===previous.item.phone);
     if(!item||item.originVerified===false||item.customerName!==previous.item.customerName||item.service!==previous.item.service||item.budgetId!==previous.item.budgetId||item.orderId!==previous.item.orderId)return null;
     const stillAllowed=previous.action==="draft"?data.capabilities.draft&&(item.nextAction==="draft"||item.canDraft===true):data.capabilities.convert&&(item.nextAction==="convert"||item.canConvert===true)&&Boolean(item.budgetId)&&!item.orderId;
     return stillAllowed?{item,action:previous.action}:null;
    });
   }catch(err){if(active&&(timedOut||!abort.signal.aborted)){setReadStale(true);setConfirmation(null);setError(timedOut?"A consulta do funil demorou mais que o esperado. Tente novamente.":err instanceof Error?err.message:"O funil está indisponível.");}}
   finally{window.clearTimeout(timeout);if(readRequest.current===abort)readRequest.current=null;}
  }
  void read();
  const timer=window.setInterval(()=>{if(!document.hidden)void read();},20000);
  return ()=>{active=false;window.clearInterval(timer);readRequest.current?.abort();readRequest.current=null;};
 },[companyId,refresh,busy,sourceBusy,offset]);

 async function saveSource(item:Item,source:string){
  if(!board?.capabilities.source||denied||readStale||busy||locked.current||sourceLocked.current||source===item.source)return;
  sourceLocked.current=true;setSourceBusy(item.key);setOperationError("");setStatus("");
  const abort=new AbortController();writeRequest.current=abort;
  let timedOut=false;const timeout=window.setTimeout(()=>{timedOut=true;abort.abort();},12000);
  try{
   const response=await fetch("/api/atendimento/crm",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({action:"source",phone:item.phone,source}),signal:abort.signal});
   if(!live.current||abort.signal.aborted)return;
   if(response.status===401||response.status===403){setDenied(true);setBoard(null);setPipelineSummary(null);setConfirmation(null);throw new Error("Seu acesso foi alterado. Atualize o Atendimento.");}
   const data=await response.json().catch(()=>null);
   if(!live.current||abort.signal.aborted)return;
   if(!response.ok||data?.saved!==true)throw new Error(data?.error||"Não foi possível confirmar a origem.");
   setStatus("Origem do contato salva.");
  }catch(err){if(live.current&&!abort.signal.aborted)setOperationError(err instanceof Error?err.message:"Não foi possível confirmar a origem.");}
  finally{window.clearTimeout(timeout);if(writeRequest.current===abort)writeRequest.current=null;sourceLocked.current=false;if(live.current){if(timedOut)setOperationError("Não foi possível confirmar a alteração da origem. Confira o registro atualizado antes de repetir.");setReadStale(true);setConfirmation(null);setSourceBusy("");setRefresh(v=>v+1);}}
 }

 async function commit(){
  if(!confirmation||locked.current||sourceLocked.current||denied||readStale||busy||sourceBusy)return;
  const {item,action}=confirmation;
  const abort=new AbortController();writeRequest.current=abort;
  locked.current=true;setBusy(true);setOperationError("");setStatus("");
  let timedOut=false;const timeout=window.setTimeout(()=>{timedOut=true;abort.abort();},12000);
  try{
   const response=await fetch("/api/atendimento/crm",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({action,phone:item.phone,key:item.key,...(action==="convert"?{budgetId:item.budgetId}:{})}),signal:abort.signal});
   if(!live.current||abort.signal.aborted)return;
   if(response.status===401||response.status===403){setDenied(true);setBoard(null);setPipelineSummary(null);setConfirmation(null);throw new Error("Seu acesso foi alterado. Atualize o Atendimento.");}
   const data=await response.json().catch(()=>null);
   if(!live.current||abort.signal.aborted)return;
   if(!response.ok||data?.saved!==true)throw new Error(data?.error||"Alteração não confirmada. Atualize o funil antes de repetir.");
   setStatus(data.message||(action==="draft"?"Orçamento em rascunho salvo, sem envio ao cliente.":"OS aberta, sem agendamento ou cobrança."));
   setConfirmation(null);
  }catch(err){if(live.current&&!abort.signal.aborted)setOperationError(err instanceof Error?err.message:"Alteração não confirmada.");}
  finally{window.clearTimeout(timeout);if(writeRequest.current===abort)writeRequest.current=null;locked.current=false;if(live.current){if(timedOut)setOperationError("A alteração não foi confirmada a tempo. Confira se o orçamento ou a OS já existe antes de repetir.");setReadStale(true);setConfirmation(null);setBusy(false);setRefresh(v=>v+1);}}
 }

 const writeBlocked=denied||readStale||busy||Boolean(sourceBusy);
 const allItems=board?.items??[];
 const postSaleItems=postSaleCandidates(allItems);
 const loyaltyItems=loyaltyReview(allItems);
 const reactivationItems=reactivationCandidates(allItems,agendaToday(),inactiveDays);
 const maintenanceItems=maintenanceReview(allItems,agendaToday(),hygieneDays);
 const recoveryItems=allItems.filter(isEligibleCrmRecovery);
 const journeyGroups={recovery:recoveryItems,postSale:postSaleItems,maintenance:maintenanceItems,reactivation:reactivationItems,loyalty:loyaltyItems};
 const eligibleJourneyGroups=filterJourneyCandidates<{phone:string}>(journeyGroups,allItems,{source:journeySource,requireCustomer:true});
 const preview=journeyPreview(eligibleJourneyGroups,journey);
 const plannedTasks=journeyPlan(eligibleJourneyGroups,journey,agendaToday(),journeyDelay,businessDays,excludedDates,dailyLimit);
 const journeySources=[...new Set(allItems.map(item=>item.source).filter((source):source is string=>Boolean(source)))].sort();
 const recoveryKeys=new Set(recoveryItems.map(item=>item.key));
 const recoveryValue=recoveryItems.reduce((sum,item)=>sum+(typeof item.value==="number"&&Number.isFinite(item.value)?item.value:0),0);
 const filteredPageItems=allItems.filter(item=>matchesCrmPipelineFilter(item,{search:effectiveSearch,source:sourceFilter,recoveryOnly:false}));
 const scopedReturnCount=filteredPageItems.filter(isEligibleCrmRecovery).length;
 const visibleItems=sortCrmOpportunities(recoveryOnly?filteredPageItems.filter(isEligibleCrmRecovery):filteredPageItems,opportunitySort);
 const confirmedSummary=summaryKey===requestedSummaryKey?pipelineSummary:null;
 const effectiveSummaryState=summaryKey===requestedSummaryKey?summaryState:"loading";
 const actual=[...new Set(visibleItems.map(displayStage))];
 const stages=[...knownStages.filter(stage=>actual.includes(stage)),...actual.filter(stage=>!knownStages.includes(stage))];
 const currentPageSummary=summarizeCrmItems(visibleItems);
 const activeCount=currentPageSummary.active,quoteValue=currentPageSummary.valueCents/100,sentCount=currentPageSummary.sent,completedCount=currentPageSummary.completed;
 const sourceSummary=leadSources.map(source=>{
  const opportunities=visibleItems.filter(item=>(item.source||"WhatsApp")===source);
  const converted=opportunities.filter(item=>Boolean(item.orderId)).length;
  return {source,count:opportunities.length,converted,rate:opportunities.length?Math.round(converted*100/opportunities.length):0};
 }).filter(item=>item.count>0);
 const money=(value:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value);
 return <section className={styles.crmPanel}>
  <header className={styles.crmPipelineHeader}><div><h2>Funil comercial</h2><p>Os cartões avançam conforme o orçamento e a ordem de serviço registrados no ProAR. Abrir uma OS não reserva horário.</p></div>
   <button type="button" disabled={busy} onClick={()=>{setError("");setRefresh(v=>v+1);}}>Atualizar funil</button></header>
  {error&&<div role="alert" className={styles.crmReadError}><span>{error}</span>{!denied&&<button type="button" disabled={busy} onClick={()=>{setError("");setRefresh(v=>v+1);}}>Tentar novamente</button>}</div>}{operationError&&<div role="alert" className={styles.crmReadError}><span>{operationError}</span><button type="button" onClick={()=>setOperationError("")}>Fechar aviso</button></div>}{status&&<p role="status">{status}</p>}{readStale&&board&&!denied&&<p role="status" className={styles.crmReadError}>Exibindo a última consulta confirmada. Atualize o funil para voltar a alterar os registros.</p>}
  {!denied&&<nav className={styles.crmViews} aria-label="Áreas do CRM">{([["funil","Funil comercial"],["carteira","Carteira e triagem"],["jornadas","Jornadas"],["relatorios","Indicadores"]] as const).map(([view,label])=><button key={view} type="button" disabled={busy||Boolean(confirmation)} aria-pressed={workspaceView===view} onClick={()=>setWorkspaceView(view)}>{label}</button>)}</nav>}
  <div className={styles.crmViewBody} hidden={workspaceView!=="carteira"}>{!denied&&children}</div>
  <div className={styles.crmViewBody} hidden={workspaceView!=="funil"}>
  {board&&!denied&&<>
  <p role="status">{effectiveSummaryState==="loading"?"Consultando indicadores além da página atual…":effectiveSummaryState==="unavailable"?"Indicadores gerais indisponíveis. Exibindo apenas os cartões desta página; use Atualizar funil para tentar novamente.":confirmedSummary?.summary.complete?"Indicadores dos registros acessíveis e filtrados no canal integrado ao CRM.":"Consulta parcial: indicadores dos registros encontrados, não do total da carteira."} {confirmedSummary?.scope.accountNumber? "WhatsApp final "+confirmedSummary.scope.accountNumber.slice(-4)+".": "Canal principal integrado ao CRM."} Os demais números podem ter conversas próprias na Central.</p>
  <div className={styles.crmInsights} aria-label={confirmedSummary?"Indicadores filtrados do canal CRM":"Indicadores desta página do funil"}>
   <article><small>REGISTROS DO FUNIL</small><strong>{confirmedSummary?.summary.total??visibleItems.length}</strong><span>{confirmedSummary?.summary.active??activeCount} em andamento</span></article>
   <article><small>ORÇAMENTOS EM NEGOCIAÇÃO</small><strong>{confirmedSummary?.summary.sent??sentCount}</strong><span>enviados ou aprovados</span></article>
   <article><small>VALOR DOS REGISTROS</small><strong>{money(confirmedSummary?confirmedSummary.summary.valueCents/100:quoteValue)}</strong><span>{confirmedSummary?"valores registrados no recorte consultado":"valores registrados nesta página"}</span></article>
   <article><small>OS CONCLUÍDAS / FATURADAS</small><strong>{confirmedSummary?.summary.completed??completedCount}</strong><span>{confirmedSummary?"no recorte consultado":"nesta página do funil"}</span></article>
  </div></>}
  </div>
  <div className={styles.crmViewBody} hidden={workspaceView!=="jornadas"}>
  {board&&<section className={styles.crmRecoveryPanel} aria-label="Jornadas de relacionamento">
   <h3>Jornadas de relacionamento</h3>
   <small>Selecione uma jornada para revisar oportunidades nesta página. Nenhuma mensagem é disparada.</small>
   <details><summary>Simular jornadas</summary><label>Origem do contato<select value={journeySource} onChange={event=>setJourneySource(event.target.value)}><option value="">Todas</option>{journeySources.map(source=><option key={source} value={source}>{source}</option>)}</select></label><small>Condições obrigatórias: cliente vinculado, contato elegível para revisão e ausência de tarefa pendente conforme dados do CRM. Filtro aplicado apenas à simulação.</small><div className={styles.crmRecoveryMetrics}><span><strong>{preview.total}</strong> contatos distintos</span><span><strong>{preview.overlap}</strong> sobreposições</span></div><small>Simulação local: prioridade de revisão recuperação, pós-venda, manutenção, reativação e fidelização. Não valida consentimento de marketing nem autoriza envio. Os números não representam toda a carteira.</small><label>Prazo sugerido para retorno<select value={journeyDelay} onChange={event=>setJourneyDelay(Number(event.target.value))}>{[0,1,3,7,15,30].map(days=><option key={days} value={days}>{days===0?"Hoje":days+" dias"}</option>)}</select></label><button type="button" onClick={()=>{try{localStorage.setItem(preferenceKey,JSON.stringify(journeyPreferences({delay:journeyDelay,time:journeyTime,dailyLimit,businessDays,excludedDates})));setPreferenceStatus("Preferências salvas neste navegador.");}catch{setPreferenceStatus("Não foi possível salvar as preferências locais.");}}}>Salvar preferências neste navegador</button><small role="status">{preferenceStatus}</small><label>Limite diário de tarefas planejadas<select value={dailyLimit} onChange={event=>setDailyLimit(Number(event.target.value))}>{[5,10,20,50,0].map(limit=><option key={limit} value={limit}>{limit||"Sem limite"}</option>)}</select></label><small>Distribui somente esta simulação; não contabiliza tarefas já existentes.</small><label>Horário sugerido<select value={journeyTime} onChange={event=>setJourneyTime(event.target.value)}>{["08:00","09:00","10:00","11:00","13:00","14:00","15:00","16:00","17:00"].map(time=><option key={time} value={time}>{time}</option>)}</select></label><label><input type="checkbox" checked={businessDays} onChange={event=>setBusinessDays(event.target.checked)}/> Ajustar retorno para segunda a sexta</label><small>Se a data cair no fim de semana, sugere o próximo dia útil semanal. Não consulta disponibilidade da agenda.</small><details><summary>Datas indisponíveis ({excludedDates.length})</summary><label>Feriado ou fechamento<input type="date" value={excludedDate} onChange={event=>setExcludedDate(event.target.value)}/></label><button type="button" disabled={!excludedDate||excludedDates.includes(excludedDate)||excludedDates.length>=60} onClick={()=>{setExcludedDates(current=>[...current,excludedDate].sort());setExcludedDate("");}}>Adicionar data</button>{excludedDates.map(day=><div key={day}>{day.split("-").reverse().join("/")} <button type="button" onClick={()=>setExcludedDates(current=>current.filter(value=>value!==day))}>Remover</button></div>)}<small>Datas usadas no planejamento; podem ser salvas nas preferências deste navegador, não no calendário da empresa.</small></details><div className={styles.crmRecoveryMetrics}><span><strong>{plannedTasks.length}</strong> tarefas potenciais</span>{plannedTasks.length>0&&<span>Data sugerida: {plannedTasks[0].due.split("-").reverse().join("/")}</span>}</div><small>Planejamento somente: não grava tarefas, não reserva horários e não envia mensagens.</small>{onOpenFollowUp&&plannedTasks.length>0&&<button type="button" onClick={()=>{const next=plannedTasks[0];onOpenFollowUp(next.phone,{due:next.due,time:journeyTime,note:({recovery:"Revisar orçamento e preparar retorno comercial",postSale:"Revisar satisfação após serviço",maintenance:"Revisar necessidade de manutenção ou PMOC",reactivation:"Revisar oportunidade de reativação",loyalty:"Revisar relacionamento com cliente recorrente"})[next.kind]});}}>Preparar próxima tarefa</button>}</details>
   <label>Jornada<select value={journey} onChange={event=>setJourney(event.target.value as JourneyKind|"all")}>
    <option value="all">Todas as jornadas</option>
    <option value="recovery">Recuperação de orçamentos ({recoveryItems.length})</option>
    <option value="postSale">Pós-venda ({postSaleItems.length})</option>
    <option value="maintenance">Manutenção e PMOC ({maintenanceItems.length})</option>
    <option value="reactivation">Reativação ({reactivationItems.length})</option>
    <option value="loyalty">Fidelização ({loyaltyItems.length})</option>
   </select></label>
  </section>}
  {board&&(journey==="all"||journey==="recovery")&&<section className={styles.crmRecoveryPanel} aria-label="Recuperação de orçamentos">
   <div><h3>Recuperação comercial</h3><small>Propostas com envio confirmado, consentimento vigente e retorno elegível (2h / 24h / 72h), nesta página.</small></div>
   <div className={styles.crmRecoveryMetrics}><span><strong>{recoveryItems.length}</strong> para revisar</span><span><strong>{money(recoveryValue)}</strong> em valores registrados</span></div>
   <button type="button" aria-pressed={recoveryOnly} onClick={()=>{setRecoveryOnly(value=>!value);setSearch("");setSourceFilter("Todas");setWorkspaceView("funil");}}>{recoveryOnly?"Mostrar todas as oportunidades":"Ver orçamentos para retorno"}</button>
   <small>Confira a resposta, a validade da proposta e a autorização do cliente antes de qualquer contato. Nenhum disparo é realizado automaticamente.</small>
  </section>}
  {board&&(journey==="all"||journey==="postSale")&&<details open={journey==="postSale"?true:undefined} className={styles.crmRecoveryPanel}>
   <summary>Pós-venda e satisfação · {postSaleItems.length} serviços para revisar</summary>
   <small>OS concluídas ou finalizadas no histórico recente desta página, para contatos elegíveis sem tarefa pendente. Confira se já houve retorno antes de preparar outro.</small>
   {postSaleItems.length===0&&<p>Nenhum serviço elegível nesta página.</p>}
   {postSaleItems.map(({phone,customerName,order})=><article key={order.id} className={styles.crmCardActions}>
    <span><strong>{customerName}</strong> · {order.service||"Serviço"} · OS {order.id}</span>
    <Link href={"/?tab=os&registro="+encodeURIComponent(order.id)}>Ver OS</Link>
    {onOpenFollowUp&&<button type="button" onClick={()=>onOpenFollowUp(phone)}>Preparar pós-venda</button>}
   </article>)}
   <small>A pesquisa e a mensagem devem ser revisadas pela equipe. Nada é enviado automaticamente.</small>
  </details>}
  {board&&(journey==="all"||journey==="maintenance")&&<details open={journey==="maintenance"?true:undefined} className={styles.crmRecoveryPanel}>
   <summary>Manutenção recorrente e PMOC · {maintenanceItems.length} registros para revisar</summary>
   <small>Histórico recente da página. Datas de PMOC são registros existentes; datas de higienização são sugestões de revisão, não vencimentos contratuais. Confira serviços posteriores e equipamento antes de contatar.</small>
   <label>Intervalo sugerido de higienização<select value={hygieneDays} onChange={event=>setHygieneDays(Number(event.target.value))}>{[90,120,180,365].map(days=><option key={days} value={days}>{days} dias</option>)}</select></label>
   <div className={styles.crmRecoveryMetrics}><span><strong>{maintenanceItems.filter(item=>item.kind==="pmoc").length}</strong> datas PMOC</span><span><strong>{maintenanceItems.filter(item=>item.kind==="hygiene").length}</strong> revisões sugeridas</span></div>
   {maintenanceItems.length===0&&<p>Nenhum registro elegível para revisão até os próximos 30 dias nesta página.</p>}
   {maintenanceItems.map(({phone,customerName,order,due,kind,status})=><article key={order.id} className={styles.crmCardActions}>
    <span><strong>{customerName}</strong> · {order.service||"Serviço"} · OS {order.id}</span>
    <small>{kind==="pmoc"?"Data PMOC registrada":"Revisão sugerida"}: {due.split("-").reverse().join("/")} · {status==="overdue"?"Data anterior":status==="today"?"Hoje":"Próximos 30 dias"}</small>
    <Link href={"/?tab=os&registro="+encodeURIComponent(order.id)}>Conferir OS</Link>
    {onOpenFollowUp&&<button type="button" onClick={()=>onOpenFollowUp(phone)}>Preparar retorno</button>}
   </article>)}
   <small>Não cria agendamentos, não altera PMOC e não envia mensagens automaticamente.</small>
  </details>}
  {board&&(journey==="all"||journey==="reactivation")&&<details open={journey==="reactivation"?true:undefined} className={styles.crmRecoveryPanel}>
   <summary>Reativação de clientes · {reactivationItems.length} para revisar</summary>
   <small>Clientes com último serviço concluído antigo no histórico visível e sem oportunidade aberta nesta página. Não representa inatividade confirmada em toda a base.</small>
   <label>Sem serviço concluído há<select value={inactiveDays} onChange={event=>setInactiveDays(Number(event.target.value))}>{[180,365,730].map(days=><option key={days} value={days}>{days} dias</option>)}</select></label>
   {reactivationItems.length===0&&<p>Nenhum cliente elegível nesta página.</p>}
   {reactivationItems.map(({customerId,phone,customerName,latest})=><article key={customerId} className={styles.crmCardActions}>
    <span><strong>{customerName}</strong> · {latest.service||"Serviço"} · {latest.date.slice(0,10).split("-").reverse().join("/")}</span>
    {onOpenFollowUp&&<button type="button" onClick={()=>onOpenFollowUp(phone)}>Revisar retorno comercial</button>}
   </article>)}
   <small>Confira histórico completo e autorização de contato antes de enviar. Nenhuma campanha é disparada automaticamente.</small>
  </details>}
  {board&&(journey==="all"||journey==="loyalty")&&<details open={journey==="loyalty"?true:undefined} className={styles.crmRecoveryPanel}>
   <summary>Fidelização · {loyaltyItems.length} clientes recorrentes para revisar</summary>
   <small>Clientes elegíveis com pelo menos duas OS concluídas distintas no histórico recente visível. Não é uma classificação de toda a carteira nem concede benefícios automaticamente.</small>
   {loyaltyItems.length===0&&<p>Nenhum cliente recorrente elegível nesta página.</p>}
   {loyaltyItems.map(({customerId,phone,customerName,completed})=><article key={customerId} className={styles.crmCardActions}>
    <span><strong>{customerName}</strong> · {completed} serviços concluídos no histórico visível</span>
    {onOpenFollowUp&&<button type="button" onClick={()=>onOpenFollowUp(phone)}>Preparar relacionamento</button>}
   </article>)}
  </details>}
  </div>
  <div className={styles.crmViewBody} hidden={workspaceView!=="relatorios"}>
  {board?.reportAllowed&&<><CrmConversionReport key={companyId} companyId={companyId}/><SellerCommercialReport key={"seller:"+companyId} companyId={companyId}/></>}
  {board&&sourceSummary.length>0&&<section className={styles.crmSourceSummary} aria-label="Conversão por origem nesta página">
   <h3>Conversão por origem <small>página atual</small></h3>
   <div className={styles.crmSourceRows}>{sourceSummary.map(row=><article key={row.source}><strong>{row.source}</strong><span>{row.count} oportunidade(s)</span><span>{row.converted} com OS</span><b>{row.rate}%</b></article>)}</div>
  </section>}
  </div>
  <div className={styles.crmViewBody} hidden={workspaceView!=="funil"}>
  {board&&<div className={styles.crmFilters}>
   <label>Buscar nesta página<input value={search} onChange={event=>setSearch(event.target.value)} maxLength={120} placeholder="Cliente, telefone ou serviço"/></label>
   <label>Origem<select value={sourceFilter} onChange={event=>setSourceFilter(event.target.value)}><option>Todas</option>{leadSources.map(source=><option key={source}>{source}</option>)}</select></label>
   <div className={styles.crmQuickFilters}><label>Ordenar oportunidades<select value={opportunitySort} onChange={event=>setOpportunitySort(event.target.value as CrmSort)}><option value="returns">Retornos primeiro</option><option value="score">Maior prioridade comercial</option><option value="value">Maior valor registrado</option><option value="original">Ordem original</option></select></label><button className={styles.crmReturnFilter} type="button" aria-pressed={recoveryOnly} onClick={()=>setRecoveryOnly(value=>!value)}>Retornos elegíveis ({scopedReturnCount})</button>{(search||sourceFilter!=="Todas"||recoveryOnly)&&<button type="button" onClick={()=>{setSearch("");setSourceFilter("Todas");setRecoveryOnly(false);}}>Limpar filtros</button>}</div>
   <span aria-live="polite">{visibleItems.length} de {allItems.length} oportunidades nesta página. Os indicadores consultam os mesmos filtros além desta página quando disponíveis. A ordem visual não altera as etapas nem envia mensagens.</span>
  </div>}
  {!board&&!error&&<p role="status">Consultando o funil desta empresa…</p>}
  {board&&allItems.length===0&&<p>Nenhum registro do funil nesta página do canal integrado. Isso não significa ausência de conversas nos demais números de WhatsApp.</p>}
  {board&&allItems.length>0&&visibleItems.length===0&&<p>Nenhuma oportunidade corresponde aos filtros desta página.</p>}
  {(board?.hasMore||offsets.length>1)&&<nav className={styles.crmCardActions} aria-label="Páginas do funil">
    <button type="button" disabled={busy||Boolean(confirmation)||offsets.length<=1} onClick={()=>{setBoard(null);setOffsets(previous=>previous.slice(0,-1));}}>Página anterior</button>
    <span>Página {offsets.length}</span>
    <button type="button" disabled={busy||Boolean(confirmation)||!board?.hasMore||typeof board.nextOffset!=="number"||board.nextOffset<=offset} onClick={()=>{const next=board?.nextOffset;if(typeof next==="number"&&next>offset){setBoard(null);setOffsets(previous=>[...previous,next]);}}}>Próxima página</button>
  </nav>}
  {board&&visibleItems.length>0&&<>
   <div className={styles.crmLayoutToolbar}><strong>Oportunidades por etapa</strong><div className={styles.crmLayoutOptions} role="group" aria-label="Visualização do funil"><button type="button" aria-pressed={boardLayout==="board"} onClick={()=>setBoardLayout("board")}>Quadro</button><button type="button" aria-pressed={boardLayout==="list"} onClick={()=>setBoardLayout("list")}>Lista</button></div></div>
   <div className={styles.crmPipeline} data-crm-layout={boardLayout} aria-label="Oportunidades por etapa">
   {stages.map(stage=><section key={stage} data-crm-tone={stageTone(stage)} aria-label={stageLabels[stage]||stage}><h3 className={styles.crmStageHeader}><span>{stageLabels[stage]||stage}</span><small aria-label={visibleItems.filter(entry=>displayStage(entry)===stage).length+" oportunidades"}>{visibleItems.filter(entry=>displayStage(entry)===stage).length}</small></h3>
    <div className={styles.crmStageCards}>{visibleItems.filter(entry=>displayStage(entry)===stage).map(item=><article key={item.key}>
     <div className={styles.crmCardHeadline}><strong className={styles.crmClientName}>{item.customerName?item.customerName.toLocaleUpperCase("pt-BR"):"Contato do WhatsApp"}</strong>{item.service&&<span>{item.service}</span>}</div>
     <div className={styles.crmCardBadges}><small className={styles.crmChannelBadge}>{item.accountLabel||"Origem a conferir"}</small>{typeof item.leadScore==="number"&&Number.isFinite(item.leadScore)&&<small className={styles.crmPriorityBadge} title={item.leadReasons?.join(" • ")}>Prioridade: {item.leadScore}/100</small>}{recoveryKeys.has(item.key)&&<small className={styles.crmFollowUpAlert}>Retorno elegível{typeof item.followUpHours==="number"?" · "+item.followUpHours+" h":""}</small>}</div>
     {typeof item.value==="number"&&Number.isFinite(item.value)&&<small className={styles.crmLeadValue}>{money(item.value)}</small>}
     {item.lossEvidence&&<small>Perda ({item.lossEvidence.kind==="client"?"cliente":"registro da equipe"}): {item.lossEvidence.label}</small>}
     {board.capabilities.source&&<label className={styles.crmSource}>Origem
      <select value={item.source||"WhatsApp"} disabled={writeBlocked||item.originVerified===false} onChange={event=>void saveSource(item,event.target.value)}>
       {leadSources.map(source=><option key={source}>{source}</option>)}
      </select>
     </label>}
     {item.history&&item.history.length>0&&<details className={styles.crmHistory}>
      <summary>Histórico de serviços ({item.history.length} recentes)</summary>
      <ul>{item.history.map(event=><li key={event.id}><strong>{event.id}</strong>{event.date&&<span>{event.date}</span>}{event.service&&<span>{event.service}</span>}{event.equipment&&<span>{event.equipment}</span>}{event.unit&&<span>{event.unit}</span>}{event.status&&<span>{event.status}</span>}{event.pmocDue&&<span>Próximo PMOC: {event.pmocDue.split("-").reverse().join("/")}</span>}</li>)}</ul>
     </details>}
     {item.budgetId&&<Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.budgetId)}>Orçamento {item.budgetId}</Link>}
     {item.orderId&&<Link href={"/?tab=os&registro="+encodeURIComponent(item.orderId)}>OS {item.orderId}</Link>}{item.orderStatus&&<small>Situação da OS: {item.orderStatus}</small>}{item.nextAction&&!["draft","convert"].includes(item.nextAction)&&<small>{item.nextAction}</small>}
     <div className={styles.crmCardActions}>
      <button className={styles.crmOpenConversation} type="button" onClick={()=>onOpenConversation(item.phone)}>Abrir conversa</button>
      {recoveryKeys.has(item.key)&&onOpenFollowUp&&<button type="button" onClick={()=>onOpenFollowUp(item.phone)}>Revisar tarefa de retorno</button>}
      {board.capabilities.draft&&(item.nextAction==="draft"||item.canDraft===true)&&<button type="button" disabled={writeBlocked} onClick={()=>setConfirmation({item,action:"draft"})}>Criar rascunho</button>}
      {board.capabilities.convert&&(item.nextAction==="convert"||item.canConvert===true)&&item.budgetId&&!item.orderId&&<button type="button" disabled={writeBlocked} onClick={()=>setConfirmation({item,action:"convert"})}>Gerar OS aberta</button>}
     </div>
    </article>)}</div>
   </section>)}
  </div></>}
  </div>
  {confirmation&&<section className={styles.crmPipelineReview} aria-label="Conferir ação do CRM">
   <h3>{confirmation.action==="draft"?"Preparar orçamento interno":"Gerar OS do orçamento aprovado"}</h3>
   <p>{confirmation.item.customerName||"Cliente"}{confirmation.item.service?" · "+confirmation.item.service:""}{confirmation.item.budgetId?" · "+confirmation.item.budgetId:""}</p>
   <p>{confirmation.action==="draft"?"Salvar sem preço definido. Revise itens e valores em Orçamentos antes de enviar ao cliente.":"A OS ficará aberta e vinculada ao orçamento. Nenhum horário, cobrança ou envio será criado."}</p>
   <button type="button" disabled={writeBlocked} onClick={()=>void commit()}>{busy?"Confirmando no banco…":"Confirmar no ProAR"}</button>
   <button type="button" disabled={busy} onClick={()=>setConfirmation(null)}>Cancelar</button>
  </section>}
 </section>;
}
