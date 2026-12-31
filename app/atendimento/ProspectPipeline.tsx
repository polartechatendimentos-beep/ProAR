"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Kanban,RefreshCw,Save,X,CalendarClock} from "lucide-react";
import {pipelineStages,stageLabels,actionKinds,pipelineAgendaBuckets,TASK_BATCH_LIMIT,type pipelineTaskSuggestions,type PipelineTaskSuggestion,type PipelineAgendaBucket,type PipelineAgendaRow,type pipelineAgendaView,type pipelineIndicatorView,type PipelineIndicatorRow,type PipelineFields,type PipelineStage,type ActionKind,type pipelineView} from "@/lib/chatdesk-prospect-pipeline";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type View=ReturnType<typeof pipelineView>;
const actionLabels:Record<ActionKind,string>={nenhuma:"Nenhuma",revisao:"Revisão cadastral",retorno:"Retorno comercial",visita:"Visita a planejar",proposta:"Preparar proposta"};
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
export function ProspectPipeline({companyId,planId,planName,focusLeadId,onClose,onChanged}:{companyId:string;planId:string;planName:string;focusLeadId?:string;onClose:()=>void;onChanged:()=>void}){
 const [boardView,setBoardView]=useState<"auto"|"lista"|"quadro">("auto");
 const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[query,setQuery]=useState(""),[filter,setFilter]=useState("todos");
 const [focus,setFocus]=useState(focusLeadId||"");
 const [editing,setEditing]=useState<{id:string;fields:PipelineFields;amount:string}|null>(null);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function load(){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");setEditing(null);setView(null);
  try{const r=await fetch("/api/atendimento/prospeccao/funil?id="+encodeURIComponent(planId),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});const data=await r.json();if(!r.ok)throw Error(data.error||"Funil indisponível.");if(!controller.signal.aborted)setView(data);}
  catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!editing||!view||busy)return;
  const amount=editing.amount.trim().replace(",",".");
  if(!/^\d+(?:\.\d{1,2})?$/.test(amount)){setNotice("Informe o valor estimado com até duas casas decimais.");return;}
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");
  try{
   const r=await fetch("/api/atendimento/prospeccao/funil",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({revision:view.revision,planId,leadId:editing.id,fields:{...editing.fields,estimateCents:Math.round(Number(amount)*100)}}),signal:controller.signal});
   const data=await r.json();if(!r.ok){if(r.status===409)setView(null);throw Error(data.error||"Não foi possível salvar.");}
   if(!controller.signal.aborted){setView(data);setEditing(null);setNotice("Acompanhamento registrado. Nenhuma mensagem, visita ou cobrança foi executada.");onChanged();}
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha ao salvar.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const row=view?.rows.find(r=>r.id===editing?.id);
 const rows=(view?.rows||[]).filter(r=>(!focus||r.id===focus)&&r.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))&&(filter==="todos"||filter==="atrasados"&&r.overdue||filter==="hoje"&&r.dueToday||filter==="bloqueados"&&r.blocked));
 const patch=(fields:Partial<PipelineFields>)=>setEditing(old=>old?{...old,fields:{...old.fields,...fields}}:old);
 return <section className={styles.panel}>
  <h2><Kanban size={20}/> Funil comercial — {planName}</h2><p>Acompanhamento manual de oportunidades salvas. Tarefas são lembretes internos, não disparos, ordens de serviço, agendamentos ou propostas emitidas.</p>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/> {busy?"Consultando…":"Carregar / atualizar funil"}</button><button type="button" disabled={busy} onClick={onClose}><X size={16}/> Fechar</button></div>
  {view&&<>
   <div className={prospect.metrics}>{Object.entries({"Em aberto":view.metrics.open,"Tarefas atrasadas":view.metrics.overdue,"Tarefas hoje":view.metrics.dueToday,"Valor estimado em aberto":money(view.metrics.estimateCents),"Ganhos registrados":view.metrics.won,"Perdidos registrados":view.metrics.lost,"Bloqueados / fora do raio":view.metrics.blocked}).map(([label,value])=><article key={label}><span><small>{label}</small><strong>{value}</strong></span></article>)}</div>
   {focus&&<p>Mostrando a oportunidade selecionada na agenda. <button type="button" onClick={()=>setFocus("")}>Ver todas</button></p>}
   <div className={prospect.fields}><label>Buscar empresa<input value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Filtrar<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todas</option><option value="atrasados">Tarefas atrasadas</option><option value="hoje">Tarefas de hoje</option><option value="bloqueados">Bloqueadas / fora do raio</option></select></label></div>
   <nav className={prospect.pipelineView} aria-label="Visualização do funil da pesquisa">{([["auto","Automático"],["lista","Lista"],["quadro","Quadro"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={boardView===key} onClick={()=>setBoardView(key)}>{label}</button>)}</nav><div className={prospect.kanban} data-board-view={boardView}>{pipelineStages.map(stage=><section key={stage} className={prospect.kanbanColumn}><h3>{stageLabels[stage]} · {view.counts[stage]||0}</h3>{rows.filter(r=>!r.blocked&&r.fields.stage===stage).map(r=><article key={r.id} className={prospect.kanbanLead}><strong>{r.name}</strong><small>{r.city}</small><small>{money(r.fields.estimateCents)} estimado</small>{r.fields.dueDate&&<small><CalendarClock size={14}/> {r.fields.dueDate} · {actionLabels[r.fields.nextAction]}{r.overdue?" · Atrasada":r.dueToday?" · Hoje":""}</small>}<button type="button" disabled={busy||Boolean(editing)} onClick={()=>setEditing({id:r.id,fields:r.fields,amount:(r.fields.estimateCents/100).toFixed(2)})}>Acompanhar</button></article>)}</section>)}</div>
   {rows.filter(r=>r.blocked).length>0&&<details><summary>Empresas bloqueadas, descartadas ou fora do raio</summary>{rows.filter(r=>r.blocked).map(r=><p key={r.id}>{r.name} · Acompanhamento suspenso <button type="button" disabled={busy||Boolean(editing)} onClick={()=>setEditing({id:r.id,fields:{...r.fields,stage:"perdido",nextAction:"nenhuma",dueDate:""},amount:(r.fields.estimateCents/100).toFixed(2)})}>Registrar encerramento</button></p>)}</details>}
   {editing&&row&&<form onSubmit={save}><h3>Acompanhamento — {row.name}</h3><div className={prospect.fields}><label>Etapa<select disabled={busy} value={editing.fields.stage} onChange={e=>{const stage=e.target.value as PipelineStage;patch({stage,...(["ganho","perdido"].includes(stage)?{nextAction:"nenhuma",dueDate:""}:{})});}}>{pipelineStages.filter(s=>row.blocked?s==="perdido":row.qualified||s==="novo"||s==="perdido").map(s=><option key={s} value={s}>{stageLabels[s]}</option>)}</select></label><label>Valor estimado (R$)<input disabled={busy} inputMode="decimal" value={editing.amount} onChange={e=>setEditing({...editing,amount:e.target.value})}/></label><label>Próxima tarefa<select disabled={busy||row.blocked||["ganho","perdido"].includes(editing.fields.stage)} value={editing.fields.nextAction} onChange={e=>patch({nextAction:e.target.value as ActionKind,...(e.target.value==="nenhuma"?{dueDate:""}:{})})}>{actionKinds.map(k=><option key={k} value={k}>{actionLabels[k]}</option>)}</select></label><label>Data da tarefa<input type="date" disabled={busy||editing.fields.nextAction==="nenhuma"} value={editing.fields.dueDate} onChange={e=>patch({dueDate:e.target.value})}/></label></div><label>Observação comercial<textarea disabled={busy} maxLength={500} rows={3} value={editing.fields.note} onChange={e=>patch({note:e.target.value})}/></label><div className={prospect.actions}><button disabled={busy} type="submit"><Save size={16}/> Salvar acompanhamento</button><button disabled={busy} type="button" onClick={()=>setEditing(null)}>Cancelar</button></div><details><summary>Histórico ({row.history.length})</summary>{[...row.history].reverse().map((h,i)=><p key={i}>{new Date(h.at).toLocaleString("pt-BR")} · {h.actor} · {stageLabels[h.stage]} · {h.note}</p>)}</details></form>}
  </>}
  <p role="status">{notice}</p>
 </section>;
}

const agendaLabels:Record<PipelineAgendaBucket,{label:string;tone:string}>={atrasadas:{label:"Atrasadas",tone:"red"},hoje:{label:"Hoje",tone:"amber"},proximas:{label:"Próximos 7 dias",tone:"blue"},futuras:{label:"Mais adiante",tone:"neutral"},semTarefa:{label:"Sem próxima tarefa",tone:"purple"}};
type AgendaView=ReturnType<typeof pipelineAgendaView>;
export function ProspectFollowupAgenda({companyId,revisionKey,disabled,onOpen}:{companyId:string;revisionKey:number;disabled:boolean;onOpen:(row:PipelineAgendaRow)=>void}){
 const [view,setView]=useState<AgendaView|null>(null),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const [bucket,setBucket]=useState<PipelineAgendaBucket|"todos">("todos"),[query,setQuery]=useState(""),[limit,setLimit]=useState(20);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setNotice("");setView(null);
  fetch("/api/atendimento/prospeccao/funil?view=agenda",{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async response=>{
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Agenda comercial indisponível.");
   if(!controller.signal.aborted)setView(data as AgendaView);
  }).catch(error=>{if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Falha na consulta.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[companyId,revisionKey,refresh]);
 const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 const visible=(view?.rows||[]).filter(row=>(bucket==="todos"||row.bucket===bucket)&&normalize(query).split(/\s+/).filter(Boolean).every(term=>normalize([row.name,row.city,row.planName,stageLabels[row.stage],actionLabels[row.nextAction]].join(" ")).includes(term)));
 return <section aria-label="Agenda de retornos comerciais" className={prospect.followupAgenda}>
  <p>Tarefas internas das pesquisas salvas, ordenadas por vencimento. Não enviam mensagens, não reservam horário e não criam OS.</p>
  <button type="button" disabled={loading} onClick={()=>{setRefresh(n=>n+1);setLimit(20);}}><RefreshCw size={15}/> Atualizar agenda</button>
  {loading&&<p role="status">Consultando agenda comercial…</p>}{notice&&<p role="status">{notice}</p>}
  {view&&<>
   <div className={prospect.portfolioCards} role="group" aria-label="Filtrar tarefas pelo prazo">{pipelineAgendaBuckets.map(key=><button key={key} type="button" data-tone={agendaLabels[key].tone} aria-pressed={bucket===key} onClick={()=>{setBucket(bucket===key?"todos":key);setLimit(20);}}><strong>{view.counts[key]}</strong><small>{agendaLabels[key].label}</small></button>)}</div>
   {view.suspended>0&&<p className={prospect.notice}>{view.suspended} tarefa(s) suspensa(s) por bloqueio, descarte ou raio. Não aparecem como retornos ativos.</p>}
   <div className={prospect.portfolioTools}><label>Buscar oportunidade<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setLimit(20);}} placeholder="Empresa, município, pesquisa ou tarefa"/></label><button type="button" onClick={()=>{setQuery("");setBucket("todos");setLimit(20);}}>Limpar filtros</button></div>
   <p aria-live="polite">{Math.min(limit,visible.length)} de {visible.length} registros. Data de referência: {view.today.split("-").reverse().join("/")}.</p>
   <div className={prospect.portfolioRows}>{visible.slice(0,limit).map(row=><article key={JSON.stringify([row.planId,row.leadId])} className={prospect.portfolioRow}>
    <div><strong>{row.name}</strong><small>{row.city} · {row.planName}</small><small>{stageLabels[row.stage]}</small></div>
    <div className={prospect.portfolioBadges}><span data-tone={agendaLabels[row.bucket].tone}>{agendaLabels[row.bucket].label}</span><small>{row.dueDate?row.dueDate.split("-").reverse().join("/")+" · "+actionLabels[row.nextAction]:"Definir próxima tarefa"}</small></div>
    <button type="button" disabled={disabled} onClick={()=>onOpen(row)}><CalendarClock size={15}/> Acompanhar</button>
   </article>)}</div>{!visible.length&&<p>Nenhuma oportunidade nesta visão.</p>}
   {visible.length>limit&&<button type="button" className={prospect.moreResults} onClick={()=>setLimit(n=>n+20)}>Mostrar mais {Math.min(20,visible.length-limit)} registros</button>}
   <small>As oportunidades são registros por pesquisa, não empresas únicas. Qualificação não significa autorização de contato.</small>
  </>}
 </section>;
}

type IndicatorView=ReturnType<typeof pipelineIndicatorView>;
const percentage=(value:number|null)=>value===null?"—":value.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
const indicatorItems=(row:PipelineIndicatorRow)=>[
 ["Registros",row.records,"blue"],["Qualificados",row.qualified,"green"],["Em aberto",row.open,"blue"],["Na etapa proposta",row.proposals,"purple"],["Atrasados",row.overdue,"red"],["Ganhos registrados",row.won,"green"],["Perdas registradas",row.lost,"neutral"],["Excluídos da análise",row.excluded,"neutral"],["Taxa de ganho",percentage(row.winRate),"purple"]
] as const;
export function ProspectCommercialIndicators({companyId,revisionKey,disabled,onOpen}:{companyId:string;revisionKey:number;disabled:boolean;onOpen:(planId:string)=>void}){
 const [view,setView]=useState<IndicatorView|null>(null),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const [tab,setTab]=useState<"segmentos"|"pesquisas">("segmentos"),[query,setQuery]=useState(""),[sort,setSort]=useState("qualificados");
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setNotice("");setView(null);
  fetch("/api/atendimento/prospeccao/funil?view=indicadores",{headers:{"X-Proar-Company-ID":companyId},signal:controller.signal,cache:"no-store"}).then(async response=>{
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Indicadores comerciais indisponíveis.");
   if(!controller.signal.aborted)setView(data as IndicatorView);
  }).catch(error=>{if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Falha na consulta.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[companyId,revisionKey,refresh]);
 const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 const visible=(tab==="segmentos"?view?.segments||[]:view?.plans||[]).filter(row=>normalize(row.name+" "+row.segment).includes(normalize(query))).sort((a,b)=>(sort==="ganhos"?b.won-a.won:sort==="atrasados"?b.overdue-a.overdue:sort==="registros"?b.records-a.records:b.qualified-a.qualified)||a.name.localeCompare(b.name,"pt-BR"));
 return <section className={prospect.followupAgenda} aria-label="Indicadores de prospecção">
  <p>Fotografia dos registros atuais das pesquisas salvas, excluindo bloqueados, descartados e fora do raio dos indicadores ativos. Taxa de ganho = ganhos registrados ÷ encerramentos registrados. São registros por pesquisa, não clientes únicos nem faturamento. Proposta indica a etapa atual, não um orçamento emitido.</p>
  <button type="button" disabled={loading} onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={15}/> Atualizar indicadores</button>
  {loading&&<p role="status">Consultando indicadores…</p>}{notice&&<p role="status">{notice}</p>}
  {view&&<>
   <div className={prospect.indicatorGrid} aria-label="Totais da carteira">{indicatorItems(view.total).map(([label,value,tone])=><div key={label} data-tone={tone}><strong>{value}</strong><small>{label}</small></div>)}</div>
   <small>{view.total.closed} encerramento(s) registrado(s) · {view.total.plans} pesquisa(s). Sem encerramentos, a taxa aparece como “—”.</small>
   <div className={prospect.workbenchNav} role="group" aria-label="Agrupar indicadores"><button type="button" aria-pressed={tab==="segmentos"} onClick={()=>{setTab("segmentos");setQuery("");}}>Por segmento</button><button type="button" aria-pressed={tab==="pesquisas"} onClick={()=>{setTab("pesquisas");setQuery("");}}>Por pesquisa</button></div>
   <div className={prospect.portfolioTools}><label>Buscar<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==="segmentos"?"Nome do segmento":"Nome da pesquisa ou segmento"}/></label><label>Ordenar<select value={sort} onChange={e=>setSort(e.target.value)}><option value="qualificados">Mais qualificados</option><option value="ganhos">Mais ganhos registrados</option><option value="atrasados">Mais atrasados</option><option value="registros">Mais registros</option></select></label></div>
   <div className={prospect.indicatorRows}>{visible.map(row=><article key={row.planId||row.segment} className={prospect.indicatorRow}>
    <header><div><strong>{row.name}</strong><small>{row.planId?row.segment:row.plans+" pesquisa(s)"} · {row.closed} encerramento(s)</small></div>{row.planId&&<button type="button" disabled={disabled} onClick={()=>onOpen(row.planId!)}><Kanban size={15}/> Abrir funil</button>}</header>
    <div className={prospect.indicatorGrid}>{indicatorItems(row).map(([label,value,tone])=><div key={label} data-tone={tone}><strong>{value}</strong><small>{label}</small></div>)}</div>
   </article>)}</div>{!visible.length&&<p>Nenhum indicador nesta visão.</p>}
  </>}
 </section>;
}

type TaskPreview=ReturnType<typeof pipelineTaskSuggestions>;
const taskEndpoint="/api/atendimento/prospeccao/funil/tarefas";
const taskSelectionKey=(row:PipelineTaskSuggestion)=>JSON.stringify([row.planId,row.leadId]);
export function ProspectTaskAutomation({companyId,revisionKey,disabled,onApplied}:{companyId:string;revisionKey:number;disabled:boolean;onApplied:(previous:number,next:number,count:number)=>void}){
 const [view,setView]=useState<TaskPreview|null>(null),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const [saving,setSaving]=useState(false),[query,setQuery]=useState(""),[limit,setLimit]=useState(20),[selected,setSelected]=useState<string[]>([]);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>{
  const controller=new AbortController();active.current=controller;setLoading(true);setSaving(false);setNotice("");setView(null);setSelected([]);
  fetch(taskEndpoint,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async response=>{
   const data=await response.json();
   if(!response.ok||data.mode!=="internal-tasks-only")throw Error(data.error||"Simulação indisponível.");
   if(!controller.signal.aborted)setView(data as TaskPreview);
  }).catch(error=>{if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Falha na consulta.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[companyId,revisionKey,refresh]);
 const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 const visible=(view?.rows||[]).filter(row=>normalize([row.name,row.city,row.planName,actionLabels[row.nextAction]].join(" ")).includes(normalize(query)));
 const selectedRows=(view?.rows||[]).filter(row=>selected.includes(taskSelectionKey(row)));
 function toggle(row:PipelineTaskSuggestion){
  const key=taskSelectionKey(row);setSelected(old=>old.includes(key)?old.filter(k=>k!==key):old.length<TASK_BATCH_LIMIT?[...old,key]:old);
 }
 async function apply(){
  if(!view||disabled||loading||saving||!selectedRows.length||selectedRows.length>TASK_BATCH_LIMIT||!active.current)return;
  if(!window.confirm("Criar "+selectedRows.length+" tarefa(s) internas com data "+view.dueDate.split("-").reverse().join("/")+"? Não haverá disparo de mensagem, reserva de horário ou abertura de OS."))return;
  const controller=active.current,snapshot=view;
  setSaving(true);setNotice("");
  try{
   const response=await fetch(taskEndpoint,{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},body:JSON.stringify({revision:snapshot.revision,referenceDate:snapshot.referenceDate,items:selectedRows.map(row=>({planId:row.planId,leadId:row.leadId}))}),signal:controller.signal});
   const data=await response.json();
   if(!response.ok||data.mode!=="internal-tasks-only"||data.created!==selectedRows.length)throw Error(data.error||"Não foi possível confirmar as tarefas. Atualize a simulação.");
   if(!controller.signal.aborted){setView(data as TaskPreview);setSelected([]);setNotice(data.created+" tarefa(s) salvas. Nenhuma mensagem enviada.");onApplied(snapshot.revision,data.revision,data.created);}
  }catch(error){if(!controller.signal.aborted){setView(null);setSelected([]);setNotice(error instanceof Error?error.message:"Gravação não confirmada. Atualize antes de tentar novamente.");}}
  finally{if(!controller.signal.aborted)setSaving(false);}
 }
 return <section className={prospect.followupAgenda} aria-label="Automação supervisionada de tarefas">
  <p>O sistema sugere próximas tarefas para oportunidades qualificadas, abertas e sem tarefa pendente. A criação só acontece após sua seleção e confirmação. O vencimento é o próximo dia de segunda a sexta (feriados não considerados), para acompanhamento interno.</p>
  <button type="button" disabled={loading||saving} onClick={()=>{setRefresh(n=>n+1);setLimit(20);}}>Atualizar simulação</button>
  {loading&&<p role="status">Simulando próximas tarefas…</p>}{notice&&<p role="status">{notice}</p>}
  {view&&<>
   <div className={prospect.indicatorGrid}><div data-tone="purple"><strong>{view.rows.length}</strong><small>Sugestões disponíveis</small></div><div data-tone="amber"><strong>{view.duplicateSkipped}</strong><small>Possíveis repetições excluídas</small></div><div data-tone="neutral"><strong>{view.historySkipped}</strong><small>Limite de histórico atingido</small></div><div data-tone="blue"><strong>{view.dueDate.split("-").reverse().join("/")}</strong><small>Vencimento interno</small></div></div>
   <div className={prospect.portfolioTools}><label>Buscar sugestões<input type="search" disabled={saving} value={query} onChange={e=>{setQuery(e.target.value);setLimit(20);setSelected([]);}} placeholder="Empresa, pesquisa, cidade ou tarefa"/></label><button type="button" disabled={saving||disabled||!visible.length} onClick={()=>setSelected(visible.slice(0,TASK_BATCH_LIMIT).map(taskSelectionKey))}>Selecionar até 20 desta lista</button><button type="button" disabled={saving||!selected.length} onClick={()=>setSelected([])}>Limpar seleção</button></div>
   <p aria-live="polite">{selected.length} selecionada(s) de até {TASK_BATCH_LIMIT} · {Math.min(limit,visible.length)} de {visible.length} sugestões.</p>
   <div className={prospect.portfolioRows}>{visible.slice(0,limit).map(row=><article key={taskSelectionKey(row)} className={prospect.portfolioRow}>
    <div><strong>{row.name}</strong><small>{row.city} · {row.planName}</small><small>{row.reason}</small></div>
    <div className={prospect.portfolioBadges}><span data-tone="purple">{actionLabels[row.nextAction]}</span><small>{stageLabels[row.stage]}</small></div>
    <label className={prospect.taskCheckbox}><input type="checkbox" checked={selected.includes(taskSelectionKey(row))} disabled={saving||disabled||(!selected.includes(taskSelectionKey(row))&&selected.length>=TASK_BATCH_LIMIT)} onChange={()=>toggle(row)} aria-label={"Selecionar tarefa de "+row.name}/> Selecionar</label>
   </article>)}</div>
   {!visible.length&&<p>Nenhuma sugestão nesta visão.</p>}{visible.length>limit&&<button type="button" className={prospect.moreResults} onClick={()=>setLimit(n=>n+20)}>Mostrar mais {Math.min(20,visible.length-limit)}</button>}
   <button type="button" disabled={disabled||saving||loading||!selectedRows.length} onClick={()=>void apply()}><Save size={15}/> {saving?"Salvando…":"Criar tarefas internas selecionadas"}</button>
   <small>Bloqueadas, descartadas, encerradas, fora do raio, tarefas já existentes e possíveis duplicidades não são automatizadas. A autorização de contato continua separada.</small>
  </>}
 </section>;
}
