"use client";

import { useMemo, useState } from "react";
import { BrazilianScheduleInput } from "./BrazilianScheduleInput";
import { auditDisplayText, auditReferenceMap, auditRecordLabel, auditFieldValue } from "@/lib/erp-presentation";
import {activityModule,activityActorKey,activityActorOptions} from "@/lib/activity-filter-options";
import { Activity, CalendarDays, Clock3, Filter, Search, UserRound } from "lucide-react";

type AuditRecord = {
  id?: string;
  module?: string;
  recordId?: string;
  action?: string;
  user?: string;
  displayName?: string;
  createdAt?: string;
  reason?: string;
  changes?: Record<string, { before: unknown; after: unknown }>;
};

const auditZone = "America/Sao_Paulo";
const auditDay = new Intl.DateTimeFormat("en-CA", { timeZone: auditZone, year: "numeric", month: "2-digit", day: "2-digit" });
const auditTime = new Intl.DateTimeFormat("pt-BR", { timeZone: auditZone, dateStyle: "short", timeStyle: "medium" });

// O login não diferencia maiúsculas: tiago.viana, Tiago.viana e TIAGO.VIANA são a mesma pessoa.
function actorLabel(item: AuditRecord) {
  const user = String(item.user || "").trim().toLocaleLowerCase("pt-BR");
  return item.displayName && item.displayName.toLocaleLowerCase("pt-BR") !== user
    ? `${item.displayName} (${user})`
    : user || "Usuário não identificado";
}
const PAGE_SIZE = 20;

const auditFieldLabels: Record<string, string> = {
  catalogItems: "Itens do catálogo",
  contractItems: "Itens do contrato",
  path: "Etapas da ordem",
  photos: "Fotos",
  materialCost: "Custo de materiais",
  laborCost: "Custo de mão de obra",
  travelCost: "Custo de deslocamento",
  taxCost: "Impostos",
  commissionCost: "Comissão",
  address: "Endereço",
  phone: "Telefone",
  customerId: "Cliente vinculado",
  tech: "Técnico responsável",
  date: "Data",
  time: "Horário",
  unit: "Unidade",
  unitId: "Unidade vinculada",
  status: "Situação",
  client: "Cliente",
  description: "Descrição",
  value: "Valor",
  dueDate: "Vencimento",
};

function auditDateKey(value: unknown) {
  const date = new Date(String(value ?? ""));
  return Number.isNaN(date.getTime()) ? "" : auditDay.format(date);
}

function auditValue(value: unknown, field: string, references: ReadonlyMap<string,string>) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) return value.length ? `${value.length} item(ns)` : "Vazio";
  if (typeof value === "object") return "Dados atualizados";
  if (typeof value === "number" && /(cost|price|value|valor|custo)/i.test(field)) {
    return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }
  return auditFieldValue(value,field,references);
}

function auditFieldLabel(field: unknown) {
  const raw = String(field ?? "Campo atualizado");
  if (auditFieldLabels[raw]) return auditFieldLabels[raw];
  return raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, value => value.toLocaleUpperCase("pt-BR"));
}

type Named = {id?:string;name?:string;client?:string};
export function ActivityCenter({ records, customers = [], orders = [] }: { records: AuditRecord[]; customers?:readonly Named[]; orders?:readonly Named[] }) {
  const references=useMemo(()=>auditReferenceMap(customers,orders),[customers,orders]);
  const [query, setQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState("Todos");
  const [userFilter, setUserFilter] = useState("Todos");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // Lista paginada: 230+ eventos abertos de uma vez geravam ~27 mil elementos e 43 mil px de altura.
  const [pageIndex, setPageIndex] = useState(0);
  const [openDetails, setOpenDetails] = useState<Set<string>>(() => new Set());
  const modules = useMemo(() => Array.from(new Set(records.map(activityModule))).sort((a, b) => a.localeCompare(b, "pt-BR")), [records]);
  const users = useMemo(() => activityActorOptions(records), [records]);
  const filtered = useMemo(() => records.filter(item => {
    const moduleName = String(item.module || "Sistema");
    const user = actorLabel(item);
    const text = `${item.action || ""} ${item.reason || ""} ${item.recordId || ""} ${auditRecordLabel(item.recordId,references)} ${moduleName} ${user}`.toLocaleLowerCase("pt-BR");
    const dateKey = auditDateKey(item.createdAt);
    return (!query || text.includes(query.toLocaleLowerCase("pt-BR").trim()))
      && (moduleFilter === "Todos" || activityModule(item) === moduleFilter)
      && (userFilter === "Todos" || activityActorKey(item) === userFilter)
      && (!fromDate || (dateKey && dateKey >= fromDate))
      && (!toDate || (dateKey && dateKey <= toDate));
  }).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()), [records, query, moduleFilter, userFilter, fromDate, toDate, references]);
  const rangeInvalid=Boolean(fromDate&&toDate&&fromDate>toDate);
  const filterKey = `${query}|${moduleFilter}|${userFilter}|${fromDate}|${toDate}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (lastFilterKey !== filterKey) { setLastFilterKey(filterKey); setPageIndex(0); setOpenDetails(new Set()); }
  const currentPage=Math.min(pageIndex,Math.max(0,Math.ceil(filtered.length/PAGE_SIZE)-1));
  const pageStart=currentPage*PAGE_SIZE;
  const page = filtered.slice(pageStart,pageStart+PAGE_SIZE);
  const todayKey = auditDay.format(new Date());
  const todayCount = records.filter(item => auditDateKey(item.createdAt) === todayKey).length;

  return <section className="activity-center">
    <div className="activity-hero">
      <div><span><Activity size={14} aria-hidden="true"/> RASTREABILIDADE</span></div>
      <div className="activity-today"><Clock3 size={18}/><span><small>HOJE</small><strong>{todayCount}</strong></span></div>
    </div>
    <div className="activity-toolbar">
      <label className="list-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} aria-label="Buscar ação, registro, usuário ou módulo" placeholder="Buscar no histórico"/></label>
      <label><Filter size={14}/><select aria-label="Filtrar por módulo" value={moduleFilter} onChange={event => setModuleFilter(event.target.value)}><option>Todos</option>{modules.map(item => <option key={item} value={item}>{auditDisplayText(item,references)}</option>)}</select></label>
      <label><UserRound size={14}/><select aria-label="Filtrar por usuário" value={userFilter} onChange={event => setUserFilter(event.target.value)}><option>Todos</option>{users.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
      <label className="activity-date-filter"><CalendarDays size={14}/><span>De</span><BrazilianScheduleInput aria-label="Data inicial" kind="date" value={fromDate} onValueChange={setFromDate}/></label>
      <label className="activity-date-filter"><CalendarDays size={14}/><span>Até</span><BrazilianScheduleInput aria-label="Data final" kind="date" value={toDate} onValueChange={setToDate}/></label>
    </div>
    {rangeInvalid&&<p className="sync-note" role="alert">A data inicial não pode ser posterior à data final.</p>}
    <div className="activity-stats">
      <article><small>EVENTOS REGISTRADOS</small><strong>{records.length}</strong></article>
      <article><small>RESULTADOS DESTA BUSCA</small><strong>{rangeInvalid?"—":filtered.length}</strong></article>
      <article><small>USUÁRIOS IDENTIFICADOS</small><strong>{users.length}</strong></article>
    </div>
    <div className="activity-list" aria-label="Histórico de atividades">
      {rangeInvalid?<div className="activity-empty"><Activity size={25}/><b>Corrija o período para consultar o histórico.</b></div>:page.length ? page.map((item, index) => {
        const changes = Object.entries(item.changes ?? {});
        const title = auditDisplayText(item.action || "Atividade registrada",references);
        const moduleName = auditDisplayText(item.module || "Sistema",references);
        const user = users.find(option=>option.key===activityActorKey(item))?.label||auditDisplayText(actorLabel(item),references);
        const date = new Date(item.createdAt || "");
        const timestamp = Number.isNaN(date.getTime()) ? "Data não informada" : auditTime.format(date);
        return <article className="activity-entry" key={item.id || `${moduleName}-${pageStart+index}`}>
          <span className="activity-dot"><Activity size={14}/></span>
          <div className="activity-main">
            <header><div className="activity-title"><b>{title}</b><small>{moduleName}{item.recordId ? ` • ${auditRecordLabel(item.recordId,references)}` : ""}</small></div><time dateTime={item.createdAt}>{timestamp}</time></header>
            <div className="activity-summary">
              <p>{auditDisplayText(item.reason || "Operação registrada.",references)}</p>
            </div>
            {changes.length > 0 && <details className="activity-details" open={openDetails.has(item.id || `${moduleName}-${pageStart+index}`)} onToggle={event => { const open = (event.currentTarget as HTMLDetailsElement).open; const key = item.id || `${moduleName}-${pageStart+index}`; setOpenDetails(previous => { const next = new Set(previous); if (open) next.add(key); else next.delete(key); return next; }); }}>
              <summary>{changes.length} alteração(ões) • Ver detalhes</summary>
              {openDetails.has(item.id || `${moduleName}-${pageStart+index}`) && <div className="activity-changes">{changes.map(([field, change]) => <div className="activity-change" key={field}>
                <b>{auditDisplayText(auditFieldLabel(field),references)}</b><span>{auditValue(change.before, String(field || ""),references)}</span><i>→</i><strong>{auditValue(change.after, String(field || ""),references)}</strong>
              </div>)}</div>}
            </details>}
            <footer><UserRound size={12}/><span>{user}</span></footer>
          </div>
        </article>;
      }) : <div className="activity-empty"><Activity size={25}/><b>Nenhuma atividade encontrada.</b><span>Ajuste os filtros de busca ou período.</span></div>}
    </div>
    {!rangeInvalid&&filtered.length>0&&<div className="activity-more" aria-label="Paginação do histórico"><span role="status">{pageStart+1}–{Math.min(pageStart+PAGE_SIZE,filtered.length)} de {filtered.length} atividades</span><button type="button" className="outline-btn" disabled={currentPage===0} onClick={()=>setPageIndex(currentPage-1)}>Anterior</button><button type="button" className="outline-btn" disabled={pageStart+PAGE_SIZE>=filtered.length} onClick={()=>setPageIndex(currentPage+1)}>Próxima</button></div>}
  </section>;
}
