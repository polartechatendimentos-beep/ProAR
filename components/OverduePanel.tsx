"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, WalletCards } from "lucide-react";
import type { OperationalAction } from "@/lib/action-center";
import { buildOverduePanel, rescheduleError, type OverdueOrder, type OverdueTitle } from "@/lib/overdue-panel";
import "./overdue-panel.css";

type Props = {
  serviceOrders: Record<string, unknown>[];
  modules: Record<string, Record<string, unknown>[]>;
  onOpen: (item: OperationalAction) => void;
  onReschedule?: (order: Record<string, unknown>, date: string) => Promise<unknown>;
  onShowAllOrders?: () => void;
  onShowAllTitles?: () => void;
  limit?: number;
};

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const late = (days: number) => `${days} dia${days === 1 ? "" : "s"} de atraso`;

export function OverduePanel({ serviceOrders, modules, onOpen, onReschedule, onShowAllOrders, onShowAllTitles, limit = 6 }: Props) {
  const panel = useMemo(() => buildOverduePanel(serviceOrders, modules), [serviceOrders, modules]);
  const [expanded,setExpanded]=useState(false);
  const [editing, setEditing] = useState<string>("");
  const [date, setDate] = useState(panel.today);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  if (!panel.totals.orders && !panel.totals.titles) return null;

  const openOrder = (order: OverdueOrder) => onOpen({ id: `os-overdue-${order.id}`, title: `OS atrasada • ${order.id}`, detail: [order.client, order.service].filter(Boolean).join(" • "), module: "Ordens de serviço", tone: "red", priority: 1, category: "OS", dueDate: order.date, recordId: order.id });
  const openTitle = (title: OverdueTitle) => onOpen({ id: `finance-overdue-${title.id}`, title: `Título vencido • ${title.name}`, detail: [title.client, money(title.balance)].filter(Boolean).join(" • "), module: "Financeiro", tone: "red", priority: 1, category: "Financeiro", dueDate: title.dueDate, recordId: title.id });
  const startReschedule = (order: OverdueOrder) => { setEditing(order.id); setDate(panel.today); setNotice(""); };
  const saveReschedule = async (order: OverdueOrder) => {
    if (!onReschedule || busy) return;
    const error = rescheduleError(date, panel.today);
    if (error) { setNotice(error); return; }
    const source = serviceOrders.find(item => String(item.id) === order.id);
    if (!source) { setNotice("Esta OS não está mais na lista. Atualize a página."); return; }
    setBusy(true);
    try {
      const saved = await onReschedule({ ...source, date, changeReason: "Reagendada pelo painel de atrasados" }, date);
      if (!saved) throw new Error("A gravação não foi confirmada. Confira a OS antes de repetir.");
      setEditing("");
      setNotice(`✓ ${order.id} reagendada para ${brDate(date)}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível reagendar a OS.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="panel overdue-panel" data-dashboard-accent="rose" aria-label="Painel de atrasados">
    <div className="panel-head">
      <div><span className="section-kicker"><AlertTriangle size={12} aria-hidden="true"/> ATRASADOS</span><h2>{panel.totals.orders} OS atrasada(s) e {panel.totals.titles} título(s) vencido(s)</h2><p>Valores em aberto até ontem.</p></div>
      <button type="button" className="outline-btn compact overdue-expand" aria-expanded={expanded} aria-controls="dashboard-overdue-detail" onClick={()=>setExpanded(value=>!value)}>{expanded?"Recolher detalhes":"Revisar pendências"} <ChevronRight size={14} aria-hidden="true"/></button>
    </div>
    <div className="overdue-totals">
      <div><small>OS atrasadas</small><strong>{panel.totals.orders}</strong></div>
      <div><small>A receber vencido</small><strong className="receivable">{money(panel.totals.receivable)}</strong></div>
      <div><small>A pagar vencido</small><strong className="payable">{money(panel.totals.payable)}</strong></div>
    </div>
    {notice && <p className="overdue-notice" role="status">{notice}</p>}
    <div className="overdue-columns" id="dashboard-overdue-detail" hidden={!expanded}>
      <div>
        <header><CalendarClock size={14} aria-hidden="true"/><b>Ordens de serviço</b>{onShowAllOrders && panel.orders.length > limit && <button type="button" onClick={onShowAllOrders}>Ver todas <ChevronRight size={13}/></button>}</header>
        {panel.orders.length ? <ul>{panel.orders.slice(0, limit).map(order => <li key={order.id}>
          <span title={[order.client,order.service,order.tech,brDate(order.date)].filter(Boolean).join(" • ")}><b>{order.id} • {order.client || "Cliente não informado"}</b><small>{[order.service, order.tech, brDate(order.date), late(order.daysLate)].filter(Boolean).join(" • ")}</small></span>
          {editing === order.id ? <span className="overdue-reschedule">
            <input type="date" aria-label={`Nova data para ${order.id}`} min={panel.today} value={date} onChange={event => setDate(event.target.value)}/>
            <button type="button" className="primary-btn compact" disabled={busy} onClick={() => void saveReschedule(order)}>{busy ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="outline-btn compact" disabled={busy} onClick={() => setEditing("")}>Cancelar</button>
          </span> : <span className="overdue-actions">
            <button type="button" className="outline-btn compact" title="Abre a OS para concluir" onClick={() => openOrder(order)}>Concluir</button>
            {onReschedule && <button type="button" className="outline-btn compact" onClick={() => startReschedule(order)}>Reagendar</button>}
          </span>}
        </li>)}</ul> : <p className="overdue-empty"><CheckCircle2 size={14}/> Nenhuma OS atrasada.</p>}
      </div>
      <div>
        <header><WalletCards size={14} aria-hidden="true"/><b>Títulos vencidos</b>{onShowAllTitles && panel.titles.length > limit && <button type="button" onClick={onShowAllTitles}>Ver todos <ChevronRight size={13}/></button>}</header>
        {panel.titles.length ? <ul>{panel.titles.slice(0, limit).map(title => <li key={title.id}>
          <span><b>{title.name}</b><small>{[title.client, `venceu em ${brDate(title.dueDate)}`, late(title.daysLate)].filter(Boolean).join(" • ")}</small></span>
          <span className="overdue-actions"><strong className={title.kind === "Pagar" ? "payable" : "receivable"}>{money(title.balance)}</strong><button type="button" className="outline-btn compact" onClick={() => openTitle(title)}>{title.kind === "Pagar" ? "Pagar" : "Receber"}</button></span>
        </li>)}</ul> : <p className="overdue-empty"><CheckCircle2 size={14}/> Nenhum título vencido.</p>}
      </div>
    </div>
  </section>;
}
