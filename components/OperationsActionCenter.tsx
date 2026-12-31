"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Bell, CheckCircle2, ChevronRight, Filter, Search, ShieldAlert, TimerReset } from "lucide-react";
import { accessibleOperationalActions, summarizeOperationalActions, type OperationalAction } from "@/lib/action-center";
import { resolutionPlan } from "@/lib/action-resolution";
import { buildCommandCenter } from "@/lib/command-center";
import { deriveExceptionCenter } from "@/lib/exception-derivation";
import "./operations-action-center.css";
import { OperationalReviewQueue } from "./OperationalReviewQueue";

type Props = {
  serviceOrders: Record<string, unknown>[];
  modules: Record<string, Record<string, unknown>[]>;
  onNavigate: (module: string) => void;
  onPendingSelect?: (item:OperationalAction)=>void;
  extraActions?: OperationalAction[];
  canNavigate?: (module:string)=>boolean;
};

const categories = ["Todas", "OS", "Financeiro", "Estoque", "PMOC", "Fiscal", "Compras", "Comercial", "Aprovação", "Operação", "Equipe"] as const;
const priorityLabel: Record<number,string> = {1:"Crítica",2:"Atenção",3:"Follow-up"};

export function OperationsActionCenter({ serviceOrders, modules, onNavigate, onPendingSelect, extraActions, canNavigate }: Props) {
  const [category,setCategory]=useState<(typeof categories)[number]>("Todas");
  const [priority,setPriority]=useState("Todas");
  const [query,setQuery]=useState("");
  const [groupByModule,setGroupByModule]=useState(false);
  const [page,setPage]=useState(0);
  const pageSize=12;
  const actions=useMemo(()=>accessibleOperationalActions(serviceOrders,modules,extraActions,canNavigate),[serviceOrders,modules,extraActions,canNavigate]);
  const summary=useMemo(()=>summarizeOperationalActions(actions),[actions]);
  const command=useMemo(()=>buildCommandCenter(serviceOrders,modules),[serviceOrders,modules]);
  const exceptions=useMemo(()=>deriveExceptionCenter(serviceOrders,modules),[serviceOrders,modules]);
  const visible=actions.filter(item =>
    (category==="Todas" || item.category===category) &&
    (priority==="Todas" || String(item.priority)===priority) &&
    `${item.title} ${item.detail} ${item.module} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const currentPage=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1));
  const pageItems=visible.slice(currentPage*pageSize,(currentPage+1)*pageSize);
  const groupedModules = [...new Set(pageItems.map(item => item.module))].sort((a,b)=>a.localeCompare(b,"pt-BR"));

  const resolve = (item: OperationalAction) => {
    if(onPendingSelect && item.category==="OS"){onPendingSelect(item);return;}
    const plan=resolutionPlan(item);
    onNavigate(plan.module);
    window.dispatchEvent(new CustomEvent("proar:focus-record",{detail:{module:plan.module,recordId:plan.recordId,actionId:plan.actionId,resolutionMode:plan.mode,resolutionMessage:plan.message}}));
  };

  const renderAction = (item: OperationalAction) => (
    <article key={item.id} className={`operation-action priority-${item.priority}`}>
      <span className="operation-marker"/>
      <div className="operation-main"><div className="operation-meta"><b>{item.category}</b><span>{priorityLabel[item.priority]}</span>{item.dueDate&&<time>{item.dueDate}</time>}</div><h3>{item.title}</h3><p>{item.detail}</p><small>{item.module}</small></div>
      <button className="primary-btn" onClick={()=>resolve(item)}>Resolver agora <ChevronRight size={14}/></button>
    </article>
  );

  return <section className="operations-center module-page">
    <div className="management-hero">
      <div><span className="section-kicker"><Bell size={12} aria-hidden="true"/> PRIORIDADES DA EQUIPE</span></div>
      <div className="operations-health"><CheckCircle2 size={18}/><span><b>{summary.total}</b> ação(ões) identificada(s)</span></div>
    </div>
    <div className="operations-summary">
      <article className={command.health.status==="critical"?"critical":command.health.status==="attention"?"attention":""}><CheckCircle2 size={19}/><div><small>SAÚDE DA EMPRESA</small><strong>{command.health.score}/100</strong><span>{command.health.factors[0]?.label}: {Math.round(command.health.factors[0]?.score||0)}/100</span></div></article>
      <article className="critical"><ShieldAlert size={19}/><div><small>CRÍTICAS</small><strong>{summary.critical}</strong><span>Exigem ação imediata</span></div></article>
      <article className="attention"><AlertTriangle size={19}/><div><small>ATENÇÃO</small><strong>{summary.attention}</strong><span>Prazo próximo ou risco operacional</span></div></article>
      <article className="follow"><TimerReset size={19}/><div><small>FOLLOW-UP</small><strong>{summary.followUp}</strong><span>Acompanhamento comercial/operacional</span></div></article>
      <article><Bell size={19}/><div><small>TOTAL</small><strong>{summary.total}</strong><span>Fila única de trabalho</span></div></article>
    </div>
    {onPendingSelect && canNavigate?.("Ordens de serviço") && <OperationalReviewQueue orders={serviceOrders} modules={modules} onOpen={onPendingSelect} canViewFiscal={canNavigate("Fiscal")}/>}
    <div className="management-toolbar operations-filters">
      <label className="list-search"><Search size={15}/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} aria-label="Buscar pendência" placeholder="Buscar cliente, OS, título, produto..." /></label>
      <label className="status-filter"><Filter size={14}/><select aria-label="Categoria da pendência" value={category} onChange={e=>{setCategory(e.target.value as (typeof categories)[number]);setPage(0);}}>{categories.map(item=><option key={item}>{item}</option>)}</select></label>
      <label className="status-filter"><select aria-label="Prioridade da pendência" value={priority} onChange={e=>{setPriority(e.target.value);setPage(0);}}><option>Todas</option><option value="1">Crítica</option><option value="2">Atenção</option><option value="3">Follow-up</option></select></label>
      <button type="button" className={`outline-btn compact ${groupByModule?"active":""}`} aria-pressed={groupByModule} onClick={()=>{setGroupByModule(value=>!value);setPage(0);}}>Agrupar por módulo</button>
    </div>
    <div className="panel" style={{marginBottom:16}}><div className="panel-head"><div><span className="section-kicker">FECHAMENTO E INTEGRIDADE</span><h2>{command.preClose.canClose?"Dia pronto para fechamento":"Fechamento com pendências"}</h2><p>{command.dayClose.canClose?"Todas as verificações automáticas estão consistentes.":`${command.preClose.blockers.length} verificação(ões) precisam de atenção antes do fechamento.`}</p></div><button className="outline-btn compact" onClick={()=>onNavigate("Financeiro")}>{command.dayClose.canClose?"Revisar fechamento":"Resolver pendências"}</button></div>{!command.dayClose.canClose&&<div className="workday-list">{command.dayClose.checks.filter(x=>!x.ok).map(x=><button key={x.key} onClick={()=>onNavigate(x.module)}><i/><span><b>{x.label}</b><small>{x.count} ocorrência(s){x.amount?` • R$ ${Math.abs(x.amount).toLocaleString("pt-BR",{minimumFractionDigits:2})}`:""}</small></span><ChevronRight size={15}/></button>)}</div>}</div>
    <div className="panel" style={{marginBottom:16}}><div className="panel-head"><div><span className="section-kicker">CENTRO DE EXCEÇÕES</span><h2>{exceptions.length?`${exceptions.length} exceção(ões) operacional(is)`:"Operação sem exceções críticas"}</h2><p>Fiscal, financeiro, estoque, comercial e vínculos que precisam de intervenção.</p></div></div>{exceptions.length>0&&<div className="workday-list">{exceptions.slice(0,8).map(item=><button key={item.id} onClick={()=>onNavigate(item.area)}><i/><span><b>{item.title}</b><small>{item.detail} • {item.recommendedAction}</small></span><ChevronRight size={15}/></button>)}</div>}</div><div className="operations-list">
      {groupByModule ? groupedModules.map(module => <section className="operations-module-group" key={module} aria-label={`Ações de ${module}`}>
        <header><h3>{module}</h3><span>{pageItems.filter(item=>item.module===module).length} de {visible.filter(item=>item.module===module).length} ação(ões)</span></header>
        <div className="operations-list">{pageItems.filter(item=>item.module===module).map(renderAction)}</div>
      </section>) : pageItems.map(renderAction)}
      {!visible.length&&<div className="linked-empty"><CheckCircle2 size={25}/><h4>Nenhuma ação neste filtro</h4><p>As novas pendências aparecerão automaticamente conforme os dados operacionais.</p></div>}
    </div>
    {visible.length>0&&<div className="management-toolbar operations-pagination" aria-label="Paginação das pendências"><span role="status">{currentPage*pageSize+1}–{Math.min((currentPage+1)*pageSize,visible.length)} de {visible.length} pendência(s)</span><button type="button" className="outline-btn compact" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Anterior</button><button type="button" className="outline-btn compact" disabled={(currentPage+1)*pageSize>=visible.length} onClick={()=>setPage(currentPage+1)}>Próxima</button></div>}
  </section>;
}
