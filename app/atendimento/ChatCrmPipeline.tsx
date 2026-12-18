"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {crmLossReasons as lossReasons} from "@/lib/chatdesk-crm-loss";
import Link from "next/link";
import styles from "./workspace.module.css";
import { CrmConversionReport } from "./CrmConversionReport";

import type { CrmItem as Item } from "@/lib/chatdesk-crm";
import { crmNegotiationTotals, crmServiceConversion } from "@/lib/chatdesk-crm-metrics";

type Board={reportAllowed?:boolean;items:Item[];capabilities:{draft:boolean;convert:boolean;source:boolean};hasMore?:boolean;nextOffset?:number;companyId?:string};
type Confirmation={item:Item;action:"draft"|"convert"|"loss"|"reopen"|"reviewReply"};
const stageLabels:Record<string,string>={contact:"Novo contato",qualified:"Qualificação",draft:"Orçamento em rascunho",sent:"Orçamento enviado",approved:"Orçamento aprovado",converted:"OS aberta",scheduled:"OS agendada",executing:"OS em execução",completed:"OS concluída",invoiced:"OS faturada",paid:"OS paga",closed:"Encerrado"};
const knownStages=Object.keys(stageLabels);

const businessKinds={"one-off":"Venda avulsa",recurring:"Contrato recorrente"};
const leadSources=["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"];
function displayStage(item:Item):string{
 if(item.stage!=="converted")return item.stage;
 const status=String(item.orderStatus||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 if(/cancelada|cancelado/.test(status))return "closed";
 if(/concluida|finalizada|encerrada/.test(status))return "completed";
 if(/em andamento|em execucao|em deslocamento/.test(status))return "executing";
 if(/agendada|agendado|cliente confirmado/.test(status))return "scheduled";
 return "converted";
}


export function ChatCrmPipeline({companyId,onOpenConversation,children}:{companyId:string;onOpenConversation:(phone:string)=>void;children?:ReactNode}){
 const [board,setBoard]=useState<Board|null>(null);
 const [error,setError]=useState("");
 const [status,setStatus]=useState("");
 const [busy,setBusy]=useState(false);
 const [sourceBusy,setSourceBusy]=useState("");
 const [search,setSearch]=useState("");
 const [businessFilter,setBusinessFilter]=useState("");
 const [draftKind,setDraftKind]=useState<Item["businessKind"]>();
 const [sourceFilter,setSourceFilter]=useState("Todas");
 const [refresh,setRefresh]=useState(0);
 const [offsets,setOffsets]=useState([0]);
 const [denied,setDenied]=useState(false);
 const offset=offsets.at(-1)??0;
 const [lossReason,setLossReason]=useState("");
 const [lossComment,setLossComment]=useState("");
 const [reviewMessage,setReviewMessage]=useState("");
 const [reviewKind,setReviewKind]=useState<"proposal"|"other"|"acceptance">("proposal");
 const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
 const locked=useRef(false);
 const readRequest=useRef<AbortController|null>(null);
 const writeRequest=useRef<AbortController|null>(null);
 const live=useRef(true);
 useEffect(()=>{live.current=true;return ()=>{live.current=false;writeRequest.current?.abort();};},[]);
 useEffect(()=>{
  if(busy)return;
  let active=true;
  async function read(){
   if(readRequest.current)return;
   const abort=new AbortController();readRequest.current=abort;
   try{
    const response=await fetch("/api/atendimento/crm?offset="+String(offset),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal});
    const data=await response.json();
    if(!active||abort.signal.aborted)return;
    if(!response.ok){
     if(response.status===401||response.status===403){setDenied(true);setBoard(null);setConfirmation(null);}
     throw new Error(data.error||"Não foi possível carregar o funil.");
    }
    if(data.companyId&&data.companyId!==companyId){setDenied(true);setBoard(null);setConfirmation(null);throw new Error("A empresa mudou. Atualize o Atendimento.");}
    setDenied(false);setBoard(data);setError("");
   }catch(err){if(active&&!abort.signal.aborted)setError(err instanceof Error?err.message:"O funil está indisponível.");}
   finally{if(readRequest.current===abort)readRequest.current=null;}
  }
  void read();
  const timer=window.setInterval(()=>{if(!document.hidden)void read();},20000);
  return ()=>{active=false;window.clearInterval(timer);readRequest.current?.abort();readRequest.current=null;};
 },[companyId,refresh,busy,offset]);

 async function saveSource(item:Item,source:string){
  if(!board?.capabilities.source||source===item.source||sourceBusy)return;
  setSourceBusy(item.key);setError("");setStatus("");
  try{
   const response=await fetch("/api/atendimento/crm",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({action:"source",phone:item.phone,source})});
   const data=await response.json();
   if(!response.ok||data.saved!==true)throw new Error(data.error||"Não foi possível salvar a origem.");
   setStatus("Origem do contato salva.");setRefresh(v=>v+1);
  }catch(err){setError(err instanceof Error?err.message:"Não foi possível salvar a origem.");}
  finally{setSourceBusy("");}
 }

 async function commit(){
  if(!confirmation||locked.current)return;
  const {item,action}=confirmation;
  const abort=new AbortController();writeRequest.current=abort;
  locked.current=true;setBusy(true);setError("");setStatus("");
  try{
   const response=await fetch("/api/atendimento/crm",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({action,phone:item.phone,key:item.key,...(action!=="draft"?{budgetId:item.budgetId}:{businessKind:draftKind,contextVersion:item.draftContextVersion}),...(action==="loss"?{reason:lossReason,comment:lossComment}:{}),...(action==="reviewReply"?{messageId:reviewMessage,kind:reviewKind,version:item.proposalReview?.version}:{})}),signal:abort.signal});
   const data=await response.json();
   if(!live.current||abort.signal.aborted)return;
   if(!response.ok||data.saved!==true){
    if(response.status===401||response.status===403){setDenied(true);setBoard(null);setConfirmation(null);}
    throw new Error(data.error||"O banco não confirmou a alteração. Atualize o funil antes de repetir.");
   }
   setStatus(data.message||(action==="draft"?"Orçamento em rascunho salvo, sem envio ao cliente.":"OS aberta, sem agendamento ou cobrança."));
   setConfirmation(null);
  }catch(err){if(live.current&&!abort.signal.aborted)setError(err instanceof Error?err.message:"Alteração não confirmada.");}
  finally{if(live.current&&!abort.signal.aborted){setBusy(false);setRefresh(v=>v+1);}locked.current=false;}
 }

 const allItems=board?.items??[];
 const needle=search.trim().toLocaleLowerCase("pt-BR");
 const visibleItems=allItems.filter(item=>(!businessFilter||(item.businessKind||"unclassified")===businessFilter)&&(sourceFilter==="Todas"||item.source===sourceFilter)&&(!needle||[item.customerName,item.phone,item.service].some(value=>String(value||"").toLocaleLowerCase("pt-BR").includes(needle))));
 const actual=[...new Set(visibleItems.map(displayStage))];
 const stages=[...knownStages.filter(stage=>actual.includes(stage)),...actual.filter(stage=>!knownStages.includes(stage))];
 const activeCount=visibleItems.filter(item=>!["completed","invoiced","paid","closed"].includes(displayStage(item))).length;
 const quoteValue=visibleItems.reduce((sum,item)=>sum+(typeof item.value==="number"&&Number.isFinite(item.value)?item.value:0),0);
 const sentCount=visibleItems.filter(item=>["sent","approved"].includes(displayStage(item))).length;
 const completedCount=visibleItems.filter(item=>["completed","invoiced","paid"].includes(displayStage(item))).length;
 const sourceSummary=leadSources.map(source=>{
  const opportunities=visibleItems.filter(item=>(item.source||"WhatsApp")===source);
  const converted=opportunities.filter(item=>Boolean(item.orderId)).length;
  return {source,count:opportunities.length,converted,rate:opportunities.length?Math.round(converted*100/opportunities.length):0};
 }).filter(item=>item.count>0);
 const negotiation=crmNegotiationTotals(visibleItems);
 const serviceConversion=crmServiceConversion(visibleItems);
 const scheduled = visibleItems.filter(item => item.approvalVisitDays !== undefined);
 const revised = visibleItems.filter(item => item.budgetId && (item.sentVersionCount ?? 0) > 1);
 const expiring=visibleItems.filter(item=>item.budgetId && item.proposalDueThisWeek)
  .sort((a,b)=>(a.nextActionDate || "").localeCompare(b.nextActionDate || ""));
 const dayLabel=(date:string)=>date.split("-").reverse().join("/");
 const money=(value:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value);
 return <section className={styles.crmPanel}>
  <header className={styles.crmPipelineHeader}><div><h2>Funil comercial</h2><p>Os cartões avançam conforme o orçamento e a ordem de serviço registrados no ProAR. Abrir uma OS não reserva horário.</p></div>
   <button type="button" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Atualizar funil</button></header>
  {error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}
  {board&&<div className={styles.crmInsights} aria-label="Indicadores desta página do funil">
   <article><small>OPORTUNIDADES</small><strong>{visibleItems.length}</strong><span>{activeCount} em andamento</span></article>
   <article><small>ORÇAMENTOS EM NEGOCIAÇÃO</small><strong>{sentCount}</strong><span>enviados ou aprovados</span></article>
   <article><small>VALOR DAS OPORTUNIDADES</small><strong>{money(quoteValue)}</strong><span>valores registrados nesta página</span></article>
   <article><small>OS CONCLUÍDAS / FATURADAS</small><strong>{completedCount}</strong><span>nesta página do funil</span></article>
  </div>}
  {board?.reportAllowed&&<CrmConversionReport key={companyId} companyId={companyId}/>}
  {board&&sourceSummary.length>0&&<section className={styles.crmSourceSummary} aria-label="Conversão por origem nesta página">
   <h3>Conversão por origem <small>página atual</small></h3>
   <div className={styles.crmSourceRows}>{sourceSummary.map(row=><article key={row.source}><strong>{row.source}</strong><span>{row.count} oportunidade(s)</span><span>{row.converted} com OS</span><b>{row.rate}%</b></article>)}</div>
  </section>}
  {board&&<details className={styles.crmSourceSummary}>
   <summary>Dias entre aceite e visita marcada ({scheduled.length} propostas)</summary>
   {scheduled.length ? <ul>{scheduled.map(item=><li key={item.key}>
    <Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.budgetId!)}>{item.customerName} · {item.budgetId}</Link>
    {" · "}{item.approvalVisitDays} dia(s) corrido(s)
   </li>)}</ul> : <p>Nenhuma OS da seleção tem aceite registrado e visita com data e hora.</p>}
  </details>}
  {board&&<details className={styles.crmSourceSummary}>
   <summary>Orçamentos com nova versão enviada ({revised.length})</summary>
   {revised.length ? <ul>{revised.map(item=><li key={item.key}>
    <Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.budgetId!)}>{item.customerName} · {item.budgetId}</Link>
    {" · "}{item.sentVersionCount} versões enviadas
   </li>)}</ul> : <p>Nenhum orçamento com duas versões enviadas nesta seleção.</p>}
  </details>}
  {board&&negotiation.length>0&&<details className={styles.crmSourceSummary}>
   <summary>Valor em negociação por responsável e etapa</summary>
   <ul>{negotiation.map(row=><li key={JSON.stringify([row.owner,row.stage])}>
    {row.owner || "Sem responsável comercial"} · {stageLabels[row.stage]} · {row.count} · {money(row.value)}
   </li>)}</ul>
  </details>}
  {board&&expiring.length>0&&<details className={styles.crmSourceSummary}>
   <summary>Propostas enviadas que vencem nesta semana ({expiring.length})</summary>
   <ul>{expiring.map(item=><li key={item.key}>
    <Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.budgetId || "")}>{item.customerName} · {item.budgetId}</Link>
    {item.nextActionDate&&<> · {dayLabel(item.nextActionDate)}</>}
   </li>)}</ul>
  </details>}
  {board&&serviceConversion.length>0&&<details className={styles.crmSourceSummary}>
   <summary>Conversão em OS por serviço</summary>
   <ul>{serviceConversion.map(row=><li key={row.service}>{row.service} · {row.converted} de {row.count} · {Math.round(100*row.converted/row.count)}%</li>)}</ul>
  </details>}
  {board&&<div className={styles.crmFilters}>
   <label>Buscar nesta página<input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Cliente, telefone ou serviço"/></label>
   <label>Origem<select value={sourceFilter} onChange={event=>setSourceFilter(event.target.value)}><option>Todas</option>{leadSources.map(source=><option key={source}>{source}</option>)}</select></label>
   <label>Tipo de oportunidade<select value={businessFilter} onChange={event=>setBusinessFilter(event.target.value)}>
    <option value="">Todos</option><option value="recurring">Contrato recorrente</option><option value="one-off">Venda avulsa</option><option value="unclassified">Sem classificação</option>
   </select></label>
   <span>Os indicadores e filtros consideram os atendimentos carregados nesta página.</span>
  </div>}
  {!board&&!error&&<p role="status">Consultando o funil desta empresa…</p>}
  {board&&allItems.length===0&&<p>Nenhuma oportunidade visível para este perfil.</p>}
  {board&&allItems.length>0&&visibleItems.length===0&&<p>Nenhuma oportunidade corresponde aos filtros desta página.</p>}
  {(board?.hasMore||offsets.length>1)&&<nav className={styles.crmCardActions} aria-label="Páginas do funil">
    <button type="button" disabled={busy||Boolean(confirmation)||offsets.length<=1} onClick={()=>{setBoard(null);setOffsets(previous=>previous.slice(0,-1));}}>Página anterior</button>
    <span>Página {offsets.length}</span>
    <button type="button" disabled={busy||Boolean(confirmation)||!board?.hasMore||typeof board.nextOffset!=="number"||board.nextOffset<=offset} onClick={()=>{const next=board?.nextOffset;if(typeof next==="number"&&next>offset){setBoard(null);setOffsets(previous=>[...previous,next]);}}}>Próxima página</button>
  </nav>}
  {board&&visibleItems.length>0&&<div className={styles.crmPipeline} aria-label="Oportunidades por etapa">
   {stages.map(stage=><section key={stage} aria-label={stageLabels[stage]||stage}><h3>{stageLabels[stage]||stage} <small>{visibleItems.filter(entry=>displayStage(entry)===stage).length}</small></h3>
    {visibleItems.filter(entry=>displayStage(entry)===stage).map(item=><article key={item.key}>
     <strong>{item.customerName||"Contato do WhatsApp"}</strong>
     {item.service&&<small>{item.service}</small>}
     {item.demandKind==="additional"&&<small>Pedido adicional</small>}
     {item.demandKind==="first"&&<small>Primeira oportunidade registrada para a conversa</small>}
     {item.commercialOwner&&<small>Responsável comercial · {item.commercialOwner}</small>}
     {(item.stage==="sent" || item.stage==="approved") && !item.commercialOwner &&
      <small className={styles.crmFollowUpAlert}>Proposta sem responsável comercial</small>}
     {typeof item.value==="number"&&<small className={styles.crmLeadValue}>{money(item.value)}</small>}
     {board.capabilities.source&&!item.budgetId&&<label className={styles.crmSource}>Origem
      <select value={item.source||"WhatsApp"} disabled={sourceBusy===item.key} onChange={event=>void saveSource(item,event.target.value)}>
       {leadSources.map(source=><option key={source}>{source}</option>)}
      </select>
     </label>}
     {item.budgetId&&item.source&&<small>Origem · {item.source}</small>}
     {item.businessKind&&<small>{businessKinds[item.businessKind]}</small>}
     {item.stageReason&&<small>{item.stageReason}</small>}
     {item.followUpPausedUntil&&<small>Retorno em pausa até {new Date(item.followUpPausedUntil).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small>}
     {item.lossReason&&<small>Motivo da perda · {item.lossReason}</small>}
     {item.lossComment&&<small>Comentário do cliente · {item.lossComment}</small>}
     {item.proposalResponseAt&&<small>Resposta vinculada à proposta</small>}
     {item.acceptanceEvidenceAt&&<small>Aceite desta revisão em {new Date(item.acceptanceEvidenceAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small>}
     {item.followUpOverdue&&<small className={styles.crmFollowUpAlert}>Retorno atrasado · mais de 48 h</small>}
     {item.history&&item.history.length>0&&<details className={styles.crmHistory}>
      <summary>Histórico de serviços ({item.history.length} recentes)</summary>
      <ul>{item.history.map(event=><li key={event.id}><strong>{event.id}</strong>{event.date&&<span>{event.date}</span>}{event.service&&<span>{event.service}</span>}{event.equipment&&<span>{event.equipment}</span>}{event.unit&&<span>{event.unit}</span>}{event.status&&<span>{event.status}</span>}{event.pmocDue&&<span>Próximo PMOC: {event.pmocDue.split("-").reverse().join("/")}</span>}</li>)}</ul>
     </details>}
     {item.budgetId&&<Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.budgetId)}>Orçamento {item.budgetId}</Link>}
     {item.orderId&&<Link href={"/?tab=os&registro="+encodeURIComponent(item.orderId)}>OS {item.orderId}</Link>}{item.orderStatus&&<small>Situação da OS: {item.orderStatus}</small>}{item.nextAction&&!["draft","convert"].includes(item.nextAction)&&<small>{item.nextAction}</small>}
     {item.nextActionDate&&<small>{item.nextActionDateLabel} · <time dateTime={item.nextActionDate}>{dayLabel(item.nextActionDate)}</time></small>}
     <div className={styles.crmCardActions}>
      <button type="button" onClick={()=>onOpenConversation(item.phone)}>Abrir conversa</button>
      {board.capabilities.draft&&(item.nextAction==="draft"||item.canDraft===true)&&<button type="button" onClick={()=>{setDraftKind(undefined);setConfirmation({item,action:"draft"});}}>Criar rascunho</button>}
      {item.proposalReview&&<button type="button" onClick={()=>{setReviewMessage("");setReviewKind("proposal");setConfirmation({item,action:"reviewReply"});}}>Classificar resposta</button>}
      {item.canLose&&<button type="button" onClick={()=>{setLossReason("");setLossComment("");setConfirmation({item,action:"loss"});}}>Registrar recusa</button>}
      {item.canReopen&&<button type="button" onClick={()=>setConfirmation({item,action:"reopen"})}>Recuperar oportunidade</button>}
      {board.capabilities.convert&&(item.nextAction==="convert"||item.canConvert===true)&&item.budgetId&&!item.orderId&&<button type="button" onClick={()=>setConfirmation({item,action:"convert"})}>Gerar OS aberta</button>}
     </div>
    </article>)}
   </section>)}
  </div>}
  {confirmation&&<section className={styles.crmPipelineReview} aria-label="Conferir ação do CRM">
   <h3>{{draft:"Preparar orçamento interno",convert:"Gerar OS do orçamento aprovado",reviewReply:"Classificar resposta do cliente",loss:"Registrar motivo da recusa",reopen:"Recuperar oportunidade"}[confirmation.action]}</h3>
   <p>{confirmation.item.customerName||"Cliente"}{confirmation.item.service?" · "+confirmation.item.service:""}{confirmation.item.budgetId?" · "+confirmation.item.budgetId:""}</p>
   <p>{{draft:"Salvar sem preço definido. Revise itens e valores em Orçamentos antes de enviar ao cliente.",convert:"A OS ficará aberta e vinculada ao orçamento. Nenhum horário, cobrança ou envio será criado.",reviewReply:"Selecione a mensagem e informe se ela trata desta proposta. A classificação é interna.",loss:"O orçamento ficará marcado como recusado com o motivo registrado.",reopen:"O ProAR criará um novo rascunho para revisão, com vínculo à proposta anterior."}[confirmation.action]}</p>
   {confirmation.action==="draft"&&<div>
    <label>Tipo de oportunidade<select value={draftKind||""} onChange={event=>setDraftKind(event.target.value==="recurring"?"recurring":event.target.value==="one-off"?"one-off":undefined)}>
     <option value="">Sem classificação</option><option value="recurring">Contrato recorrente</option><option value="one-off">Venda avulsa</option>
    </select></label>
    {!!confirmation.item.draftContext?.length&&<dl>{confirmation.item.draftContext.map(fact=><div key={fact.field}><dt>{fact.label}</dt><dd>{fact.text}</dd></div>)}</dl>}
   </div>}
   {confirmation.action==="loss"&&<div>
    <label>Motivo<select value={lossReason} onChange={event=>setLossReason(event.target.value)}>
     <option value="">Selecione</option>{lossReasons.map(reason=><option key={reason}>{reason}</option>)}
    </select></label>
    <label>Comentário do cliente<textarea maxLength={600} value={lossComment} onChange={event=>setLossComment(event.target.value)}/></label>
   </div>}
   {confirmation.action==="reviewReply"&&<div>
    <label>Mensagem recebida<select value={reviewMessage} onChange={event=>{
     setReviewMessage(event.target.value);
    }}>
     <option value="">Selecione</option>
     {(reviewKind==="acceptance"?confirmation.item.proposalReview?.acceptanceCandidates:confirmation.item.proposalReview?.candidates)?.map(candidate=><option key={candidate.id} value={candidate.id}>
      {new Date(candidate.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · {candidate.text}
     </option>)}
    </select></label>
    <label>Assunto<select value={reviewKind} onChange={event=>{setReviewMessage("");setReviewKind(event.target.value==="acceptance"?"acceptance":event.target.value==="other"?"other":"proposal");}}>
     <option value="proposal">Sobre esta proposta</option><option value="other">Outro assunto</option>
     {!!confirmation.item.proposalReview?.acceptanceCandidates.length && <option value="acceptance">Aceite explícito desta revisão</option>}
    </select></label>
    {reviewKind==="acceptance" && <p>Confirme somente se o texto selecionado aprova a proposta. A confirmação registra a aprovação no orçamento.</p>}
   </div>}
   <button type="button" disabled={busy||(confirmation.action==="reviewReply"&&!reviewMessage)||(confirmation.action==="loss"&&(!lossReason||(lossReason==="Outro"&&!lossComment.trim())))} onClick={()=>void commit()}>{busy?"Confirmando no banco…":"Confirmar no ProAR"}</button>
   <button type="button" disabled={busy} onClick={()=>setConfirmation(null)}>Cancelar</button>
  </section>}
  {!denied&&children}
 </section>;
}
