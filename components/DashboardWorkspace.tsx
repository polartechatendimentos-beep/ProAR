"use client";
import {moduleBrandTone} from "../lib/proar-brand-palette";
import { useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Boxes, CalendarDays, ChartNoAxesCombined, CheckCircle2, ChevronDown, ChevronRight, ClipboardList, Clock3, FileChartColumn, FileText, Filter, MoreHorizontal, ShieldCheck, ShoppingBag, ShoppingCart, TrendingUp, UsersRound, WalletCards, Zap } from "lucide-react";
import {sortOrdersByTime} from "../lib/daily-usability";
import { dashboardOrderPeriodStart, dashboardUpcomingOrders, matchesDashboardOrderScope, type DashboardOrderFilter, type DashboardOrderScope } from "@/lib/dashboard-order-filters";
import { orderVisualTone } from "@/lib/proar-visual-status";
import { agendaToday } from "@/lib/agenda-calendar";
import type { DailyActionableDigest } from "@/lib/daily-actionable-digest";
import {readDashboardAttendanceQueue,dashboardAttendanceQueueLabel,type DashboardAttendanceQueue} from "@/lib/dashboard-attendance-queue";
import { deriveOperationalActions, summarizeOperationalActions,type OperationalAction } from "@/lib/action-center";
import { OverduePanel } from "./OverduePanel";
import { financialDueCounts, isPayableTitle, titleBalance, titleDateOnly, openFinancialTitle } from "@/lib/overdue-panel";

type DashboardOrder = { id:string; client:string; unit:string; service:string; tech:string; date:string; time:string; status:string; tone:string; avatar:string };
type DashboardRecord = { id:string; name:string; category?:string; transactionType?:"Pagar"|"Receber"; value?:number; settledValue?:number; status?:string; date?:string; firstDueDate?:string; [key:string]:unknown };

export function DashboardWorkspace({ onNavigate, serviceOrders, modules, role, isAdmin, onPendingSelect, onOrderFilter, dataStatus, canNavigate, onRescheduleOrder }: { onNavigate: (s: string) => void; canNavigate: (s: string) => boolean; dataStatus: "synced" | "syncing" | "offline" | "pending"; serviceOrders: DashboardOrder[]; modules: Record<string, DashboardRecord[]>; role?: string; isAdmin:boolean; onPendingSelect:(item:OperationalAction)=>void; onOrderFilter?: (scope:DashboardOrderScope)=>void; onRescheduleOrder?: (order:Record<string,unknown>,date:string)=>Promise<unknown> }) {
  const [period, setPeriod] = useState("Este mês");
  const [periodRestored, setPeriodRestored] = useState(false);
  useEffect(() => {
    try {
      const savedPeriod = window.localStorage.getItem("proar.dashboard.period");
      if (savedPeriod && ["Hoje", "Semana", "Este mês", "Ano"].includes(savedPeriod)) setPeriod(savedPeriod);
    } catch { /* Preferência indisponível: mantém o padrão da tela. */ }
    setPeriodRestored(true);
  }, []);
  useEffect(() => {
    if (!periodRestored) return;
    try { window.localStorage.setItem("proar.dashboard.period", period); }
    catch { /* O painel segue funcional mesmo sem armazenamento local. */ }
  }, [period, periodRestored]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [technician, setTechnician] = useState("Todos");
  const [status, setStatus] = useState("Todos");
  const today = new Date();
  const todayIso = agendaToday(today);
  const [attendance,setAttendance]=useState<DashboardAttendanceQueue|null>(null);
  const [attendanceError,setAttendanceError]=useState(false);
  useEffect(()=>{
    if(!isAdmin)return;
    const controller=new AbortController();
    let inFlight=false;
    const refresh=async()=>{
      if(inFlight||controller.signal.aborted||document.visibilityState==="hidden")return;
      inFlight=true;
      try{
        const response=await fetch("/api/atendimento/pendencias",{signal:controller.signal,cache:"no-store"});
        if(!response.ok)throw new Error("Fila indisponível");
        const digest=await response.json() as DailyActionableDigest & {queue?: {waiting:number; complete:boolean}|null};
        if(!controller.signal.aborted){
          const queue=readDashboardAttendanceQueue(digest.today,digest.queue);
          setAttendance(queue);setAttendanceError(!queue);
        }
      }catch{if(!controller.signal.aborted){setAttendance(null);setAttendanceError(true);}}
      finally{inFlight=false;}
    };
    void refresh();
    const interval=window.setInterval(()=>void refresh(),60000);
    const onVisibility=()=>void refresh();
    document.addEventListener("visibilitychange",onVisibility);
    return ()=>{controller.abort();window.clearInterval(interval);document.removeEventListener("visibilitychange",onVisibility);};
  },[isAdmin,todayIso]);
  const startOfPeriod = dashboardOrderPeriodStart(todayIso,period);
  const scopeFor = (filters:DashboardOrderFilter):DashboardOrderScope => ({filters,today:todayIso,since:startOfPeriod,technician,status});
  const countFor = (filters:DashboardOrderFilter) => serviceOrders.filter(order=>matchesDashboardOrderScope(order,scopeFor(filters))).length;
  const todayOrders = sortOrdersByTime(serviceOrders.filter(order => order.date === todayIso && (technician === "Todos" || order.tech === technician) && (status === "Todos" || order.status === status)));
  const upcomingOrders=dashboardUpcomingOrders(serviceOrders,todayIso,technician,status);
  const openTodayOrder = (order: DashboardOrder) => onPendingSelect({
    id: order.id,
    recordId: order.id,
    title: order.id,
    detail: order.client,
    module: "Ordens de serviço",
    tone: "blue",
    priority: 2,
    category: "OS",
  });
  const overdueCount=countFor("Atrasadas");
  const [priorityFilter,setPriorityFilter]=useState<"all"|1|2|3>("all");
  const allWorkItems = deriveOperationalActions(serviceOrders, modules).filter(item=>canNavigate(item.module));
  const prioritySummary=summarizeOperationalActions(allWorkItems);
  const workItems = allWorkItems.filter(item=>priorityFilter==="all"||item.priority===priorityFilter).slice(0,8);
  const financialRecords = (modules.Financeiro ?? []).filter(record => {
    const date = titleDateOnly(record.date || record.firstDueDate);
    return !date || (date >= startOfPeriod && date <= todayIso);
  });
  const receivableOpen = financialRecords.filter(record => !isPayableTitle(record) && openFinancialTitle(record)).reduce((sum,record)=>sum+titleBalance(record),0);
  const payableOpen = financialRecords.filter(record => isPayableTitle(record) && openFinancialTitle(record)).reduce((sum,record)=>sum+titleBalance(record),0);
  const predictedResult = receivableOpen - payableOpen;
  const moneyDashboard = (value:number) => value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  // Vencimentos abrangem toda a carteira, independentemente do recorte mensal acima.
  const dueCounts = financialDueCounts(modules.Financeiro ?? [], todayIso);
  const overdueFinancialCount = dueCounts.overdue;
  const dueTodayFinancialCount = dueCounts.today;
  const technicians = ["Todos", ...Array.from(new Set(serviceOrders.map(order=>order.tech).filter(Boolean)))];
  const statuses = ["Todos", ...Array.from(new Set(serviceOrders.map(order=>order.status).filter(Boolean)))];
  const roleShortcuts = /t[eé]cnico/i.test(role || "") ? [
    { label:"Minha agenda", module:"Agenda", accent:"cyan", caption:"Horários e visitas", icon:CalendarDays },
    { label:"Ordens de serviço", module:"Ordens de serviço", accent:"cyan", caption:"Abrir e acompanhar", icon:ClipboardList },
    { label:"Equipamentos", module:"Equipamentos", accent:"emerald", caption:"Histórico e cadastro", icon:Boxes },
    { label:"PMOC", module:"PMOC e conformidade", accent:"emerald", caption:"Planos e certificados", icon:ShieldCheck },
  ] : /finance/i.test(role || "") ? [
    { label:"Financeiro", module:"Financeiro", accent:"emerald", caption:"Caixa e lançamentos", icon:WalletCards },
    { label:"Central de pendências", module:"Central de pendências", accent:"amber", caption:"O que precisa de atenção", icon:Bell },
    { label:"Compras", module:"Compras", accent:"amber", caption:"Pedidos e fornecedores", icon:ShoppingCart },
    { label:"Relatórios", module:"Relatórios", accent:"violet", caption:"PDF e indicadores", icon:FileChartColumn },
  ] : /vendedor/i.test(role || "") ? [
    { label:"Clientes", module:"Clientes", accent:"emerald", caption:"Cadastros e histórico", icon:UsersRound },
    { label:"Orçamentos", module:"Orçamentos", accent:"violet", caption:"Propostas e aprovações", icon:FileText },
    { label:"Vendas", module:"Vendas", accent:"cyan", caption:"PDV e recebimentos", icon:ShoppingBag },
    { label:"Central de pendências", module:"Central de pendências", accent:"amber", caption:"O que precisa de atenção", icon:Bell },
  ] : [
    { label:"Central de pendências", module:"Central de pendências", accent:"amber", caption:"O que precisa de atenção", icon:Bell },
    { label:"Ordens de serviço", module:"Ordens de serviço", accent:"cyan", caption:"Abrir e acompanhar", icon:ClipboardList },
    { label:"Financeiro", module:"Financeiro", accent:"emerald", caption:"Caixa e lançamentos", icon:WalletCards },
    { label:"Relatórios", module:"Relatórios", accent:"violet", caption:"PDF e indicadores", icon:FileChartColumn },
  ];
  const metricsReady=dataStatus==="synced"||dataStatus==="offline";
  const dashboardStats = [
    { icon: ClipboardList, filter:"Em aberto", label: "OS em aberto", note: "Por data agendada no período", tone: "blue", accent: "cyan", trend: period },
    { icon: Activity, filter:"Em andamento", label: "Em andamento", note: "Por data agendada no período", tone: "cyan", accent: "violet", trend: period },
    { icon: CheckCircle2, filter:"Concluídas", label: "Concluídas", note: "Por data agendada no período", tone: "green", accent: "emerald", trend: period },
    { icon: AlertTriangle, filter:"Atrasadas", label: "Atrasadas", note: !metricsReady ? "Aguardando leitura" : overdueCount ? "Abertas com data anterior a hoje" : "Nenhuma OS atrasada", tone: "red", accent: overdueCount ? "rose" : "neutral", trend: "Até ontem" },
  ] as const;
  const dataLabels = {synced:"Dados sincronizados",syncing:"Sincronizando dados",offline:"Dados locais",pending:"Aguardando sincronização"};
  const visibleShortcuts = roleShortcuts.filter(item=>canNavigate(item.module));
  return <div className="dashboard-accents">
    {visibleShortcuts.length > 0 && <section className="role-shortcuts" aria-label="Atalhos do perfil">
      {visibleShortcuts.map(({label,module,icon:Icon,accent,caption})=><button type="button" key={module} data-dashboard-accent={accent} data-proar-brand={moduleBrandTone(module)} data-proar-brand-detail onClick={()=>onNavigate(module)}><span className="shortcut-icon"><Icon size={17} aria-hidden="true"/></span><span className="shortcut-label">{label}<small>{caption}</small></span><ChevronRight className="shortcut-arrow" size={15} aria-hidden="true"/></button>)}
    </section>}
    <section className="command-row">
      <div className="periods">{["Hoje", "Semana", "Este mês", "Ano"].map(p => <button type="button" aria-pressed={period===p} className={period === p ? "active" : ""} onClick={() => setPeriod(p)} key={p}>{p}</button>)}</div>
      <div className="live-status" role="status" data-dashboard-accent={dataStatus==="synced"?"emerald":dataStatus==="offline"?"amber":"cyan"}><i/><span>{dataLabels[dataStatus]}</span></div>
      <button className={`filter-btn ${filtersOpen?"active":""}`} onClick={()=>setFiltersOpen(value=>!value)} aria-expanded={filtersOpen}><Filter size={14}/> Mais filtros <ChevronDown size={13}/></button>
    </section>
    {filtersOpen && <section className="dashboard-filters" aria-label="Filtros do painel">
      <label>Técnico<select value={technician} onChange={event=>setTechnician(event.target.value)}>{technicians.map(item=><option key={item}>{item}</option>)}</select></label>
      <label>Situação<select value={status} onChange={event=>setStatus(event.target.value)}>{statuses.map(item=><option key={item}>{item}</option>)}</select></label>
      <button className="outline-btn" onClick={()=>{setTechnician("Todos");setStatus("Todos");}}>Limpar filtros</button>
    </section>}
    <section className="stat-grid" aria-label="Indicadores das ordens de serviço">{dashboardStats.map(({icon: Icon, filter, label, note, tone, accent, trend}) => {
      const content=<><span className="stat-top"><span className={`stat-icon ${tone}`}><Icon size={21} strokeWidth={1.8} aria-hidden="true"/></span><span className={`trend ${tone}`}>{trend}</span></span>
        <span className="stat-value"><strong>{metricsReady?String(countFor(filter)).padStart(2,"0"):"—"}</strong><span>{label}</span></span><small>{note}</small></>;
      const className=`stat-card dashboard-order-card ${tone}`;
      return onOrderFilter ? <button type="button" className={className} data-dashboard-accent={accent} key={filter} onClick={()=>onOrderFilter(scopeFor(filter))}>{content}<ChevronRight className="dashboard-order-arrow" size={16} aria-hidden="true"/></button> : <article className={className} data-dashboard-accent={accent} key={filter}>{content}</article>;
    })}</section>
    <section className="content-grid dashboard-operational-grid">
      <div className="panel orders-panel dashboard-today-orders" data-dashboard-accent="cyan" data-today-empty={!todayOrders.length}>
        <div className="panel-head"><div><span className="section-kicker"><Zap size={12}/> OPERAÇÃO DE HOJE</span><h2>Ordens de serviço</h2><p>{today.toLocaleDateString("pt-BR")}</p></div><button type="button" className="dashboard-today-agenda" onClick={() => onNavigate("Agenda")}>Ver agenda completa <ArrowRight size={13}/></button></div>
        {todayOrders.length > 0 && <>
          <div className="table-wrap dashboard-today-table"><table><thead><tr><th>ORDEM</th><th>CLIENTE / SERVIÇO</th><th>TÉCNICO</th><th>HORÁRIO</th><th>SITUAÇÃO</th><th /></tr></thead><tbody>
          {todayOrders.map(o => <tr key={o.id}><td><b className="order-id">{o.id}</b></td><td><div className="client-cell" title={`${o.client} • ${o.service} • ${o.unit}`}><span>{o.avatar}</span><div><strong>{o.client}</strong><small>{o.service} • {o.unit}</small></div></div></td><td><div className="tech" title={o.tech}><span>{o.tech.split(" ").map(x => x[0]).slice(0,2).join("")}</span>{o.tech}</div></td><td><div className="time"><Clock3 size={12}/><b>{o.time}</b></div></td><td><span className={`status ${o.tone}`} data-proar-tone={orderVisualTone(o.status)}><i aria-hidden="true"/> {o.status}</span></td><td><button className="more" aria-label={`Abrir ${o.id}`} type="button" onClick={() => openTodayOrder(o)}><ChevronRight size={16}/></button></td></tr>)}
        </tbody></table></div>
          <ul className="dashboard-today-list" aria-label="Ordens de serviço de hoje">
            {todayOrders.map(order => (
              <li key={order.id}>
                <button type="button" className="dashboard-today-card" onClick={() => openTodayOrder(order)}>
                  <span className="dashboard-today-avatar" aria-hidden="true">{order.avatar || <UsersRound size={18}/>}</span>
                  <span className="dashboard-today-client">
                    <strong>{order.client || "Cliente não informado"}</strong>
                    {order.unit && <small>{order.unit}</small>}
                  </span>
                  <ChevronRight className="dashboard-today-open" size={18} aria-hidden="true"/>
                  <span className="dashboard-today-service">{order.service || "Serviço não informado"}</span>
                  <span className="dashboard-today-meta">
                    <b className="order-id">{order.id}</b>
                    {order.time && <span><Clock3 size={14} aria-hidden="true"/>{order.time}</span>}
                    {order.tech && <span><UsersRound size={14} aria-hidden="true"/>{order.tech}</span>}
                    {order.status && <span className={`status ${order.tone}`} data-proar-tone={orderVisualTone(order.status)}>{order.status}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>}
        {!todayOrders.length && <div className="linked-empty"><CalendarDays size={22}/><h4>{metricsReady?(technician!=="Todos"||status!=="Todos"?"Nenhuma OS hoje nestes filtros":"Nenhum atendimento para hoje"):"Conferindo a agenda…"}</h4><p>{metricsReady?"Confira os próximos agendamentos registrados.":"Aguarde a leitura dos registros antes de interpretar a agenda."}</p></div>}
        {metricsReady&&!todayOrders.length&&upcomingOrders.length>0&&<section className="dashboard-upcoming" aria-label="Próximas ordens registradas"><h3><CalendarDays size={16}/> Próximas OS na base carregada</h3><div className="dashboard-upcoming-list">{upcomingOrders.map(o=><button type="button" key={o.id} onClick={()=>openTodayOrder(o)}><span className="dashboard-upcoming-date"><b>{o.date.split("-").reverse().join("/")}</b><small>{o.time||"Horário a definir"}</small></span><span className="dashboard-upcoming-copy"><strong>{o.client||"Cliente não informado"}</strong><small>{o.service||"Serviço não informado"} · {o.tech||"Sem técnico"}</small></span><ChevronRight size={16} aria-hidden="true"/></button>)}</div><small>Agendamentos registrados, não horários disponíveis.</small></section>}
      </div>
      <aside className="side-stack">
        <div className="panel financial" data-dashboard-accent="emerald">
          <div className="panel-head"><div><span className="section-kicker"><ChartNoAxesCombined size={12}/> PERFORMANCE</span><h2>Resumo financeiro</h2><p>{!metricsReady?"Aguardando leitura":financialRecords.length ? `${financialRecords.length} título(s) no período` : "Sem lançamentos no período"}</p></div><button aria-label="Abrir financeiro" onClick={()=>onNavigate("Financeiro")}><MoreHorizontal size={17}/></button></div>
          <div className="finance-total" data-dashboard-accent={predictedResult<0?"rose":predictedResult>0?"emerald":"neutral"}><small>RESULTADO PREVISTO</small><strong>{metricsReady?moneyDashboard(predictedResult):"—"}</strong><span><TrendingUp size={12}/> {period}</span></div>
          <div className="finance-split"><div><span className="money-icon green" data-dashboard-accent="emerald"><ArrowUpRight size={17}/></span><small>A receber</small><strong>{metricsReady?moneyDashboard(receivableOpen):"—"}</strong></div><div><span className="money-icon red" data-dashboard-accent="rose"><ArrowDownRight size={17}/></span><small>A pagar</small><strong>{metricsReady?moneyDashboard(payableOpen):"—"}</strong></div></div>
          <div className="finance-split" aria-label="Situação dos vencimentos de toda a carteira">
            <div><span className="money-icon red" data-dashboard-accent="rose"><Clock3 size={16}/></span><small>Vencidos (todos)</small><strong>{metricsReady?overdueFinancialCount:"—"}</strong></div>
            <div><span className="money-icon" data-dashboard-accent="amber"><CalendarDays size={16}/></span><small>Vencem hoje</small><strong>{metricsReady?dueTodayFinancialCount:"—"}</strong></div>
          </div>
        </div>
        <div className="panel alerts" data-dashboard-accent="amber">
          <div className="panel-head"><div><span className="section-kicker"><AlertTriangle size={12}/> CENTRAL DE TRABALHO DO DIA</span><h2>Próximas ações</h2><p>Somente o que precisa de atenção agora.</p></div><button className="outline-btn compact" onClick={()=>onNavigate("Central de pendências")}>{metricsReady?prioritySummary.total:"—"} ação(ões)</button></div>
          <div className="manager-priority-filters" role="group" aria-label="Prioridades das ações" style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:8}}>{([["all","Todas",prioritySummary.total,"neutral"],[1,"Críticas",prioritySummary.critical,"rose"],[2,"Atenção",prioritySummary.attention,"amber"],[3,"Acompanhar",prioritySummary.followUp,"cyan"]] as const).map(([key,label,count,tone])=><button key={key} type="button" className="outline-btn compact" aria-pressed={priorityFilter===key} data-proar-tone={tone} onClick={()=>setPriorityFilter(key)}>{label} <b>{metricsReady?count:"—"}</b></button>)}</div>
          {isAdmin&&<a className="outline-btn compact" href="/automacoes#monitoramento-fluxos">Monitoramento de automações</a>}
          {isAdmin&&<a className="outline-btn compact" href="/atendimento/pendencias">
            {dashboardAttendanceQueueLabel(attendance,todayIso,attendanceError)}
          </a>}
          {workItems.length ? <div className="workday-list">{workItems.map(item=><button key={item.id} className={item.tone} onClick={()=>onPendingSelect(item)}><i/><span><b>{item.title}</b><small>{item.detail}</small></span><ChevronRight size={15}/></button>)}</div> : <div className="linked-empty"><CheckCircle2 size={22}/><h4>{metricsReady?(priorityFilter==="all"?"Nenhuma ação nas fontes visíveis":"Nenhuma ação nesta prioridade"):"Conferindo pendências…"}</h4><p>{metricsReady?"Os indicadores usam somente dados disponíveis ao seu perfil.":"Aguarde a leitura dos dados."}</p></div>}
        </div>
      </aside>
    </section>
    <OverduePanel serviceOrders={serviceOrders as unknown as Record<string,unknown>[]} modules={modules as unknown as Record<string,Record<string,unknown>[]>} onOpen={onPendingSelect} onReschedule={onRescheduleOrder} onShowAllOrders={onOrderFilter?()=>onOrderFilter(scopeFor("Atrasadas")):undefined} onShowAllTitles={canNavigate("Financeiro")?()=>onNavigate("Financeiro"):undefined}/>
  </div>;
}
