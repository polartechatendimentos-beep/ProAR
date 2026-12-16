"use client";
import { useMemo, useState } from "react";
import { CalendarClock, Hourglass, XCircle } from "lucide-react";

type Order = { id: string; client: string; service?: string; date?: string; time?: string; status: string; tech?: string; changeReason?: string; cancellationReason?: string };

/** Item 2: revisão em massa das OS atrasadas (reagendar, marcar espera do cliente, cancelar com motivo). */
export function OverdueOrdersReview<T extends Order>({ orders, canEdit, onApply }: { orders: T[]; canEdit: boolean; onApply: (changed: T[]) => Promise<boolean> }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const sorted = useMemo(() => [...orders].sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))), [orders]);
  const chosen = sorted.filter(order => selected.has(order.id));
  const allSelected = sorted.length > 0 && chosen.length === sorted.length;
  const toggle = (id: string) => setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const apply = async (label: string, change: (order: T) => T) => {
    if (!chosen.length || busy) return;
    setBusy(true); setNotice("");
    const ok = await onApply(chosen.map(change));
    setBusy(false);
    if (ok) { setNotice(`${label}: ${chosen.length} OS atualizada${chosen.length === 1 ? "" : "s"}.`); setSelected(new Set()); }
  };
  if (!sorted.length) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <details className="overdue-review" open>
    <summary><b>Revisar atrasadas em massa</b> <small>{sorted.length} OS com data passada e ainda abertas</small></summary>
    <p>Selecione as OS e escolha o que fazer. Concluir continua sendo feito na OS, porque exige serviço e valor.</p>
    <div className="overdue-review-actions" role="group" aria-label="Ações em massa">
      <label><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(sorted.map(order => order.id)))}/> Todas ({chosen.length}/{sorted.length})</label>
      <label>Nova data<input type="date" min={today} value={date} onChange={event => setDate(event.target.value)}/></label>
      <button type="button" className="outline-btn" disabled={!canEdit || busy || !chosen.length || !date} onClick={() => void apply("Reagendadas", order => ({ ...order, date, status: "Reagendada", changeReason: "Reagendada na revisão de atrasadas" }))}><CalendarClock size={15}/> Reagendar</button>
      <button type="button" className="outline-btn" disabled={!canEdit || busy || !chosen.length} onClick={() => void apply("Aguardando cliente", order => ({ ...order, status: "Aguardando retorno", changeReason: "Aguardando retorno do cliente (revisão de atrasadas)" }))}><Hourglass size={15}/> Aguardando cliente</button>
      <label>Motivo do cancelamento<input value={reason} maxLength={200} placeholder="Ex.: cliente desistiu" onChange={event => setReason(event.target.value)}/></label>
      <button type="button" className="outline-btn danger" disabled={!canEdit || busy || !chosen.length || reason.trim().length < 5} onClick={() => void apply("Canceladas", order => ({ ...order, status: "Cancelada", changeReason: reason.trim(), cancellationReason: reason.trim() }))}><XCircle size={15}/> Cancelar</button>
    </div>
    {notice && <p className="sync-note" role="status">{notice}</p>}
    <ul className="overdue-review-list">{sorted.map(order => <li key={order.id}><label><input type="checkbox" checked={selected.has(order.id)} onChange={() => toggle(order.id)}/><b>{order.id}</b><span>{order.client}</span><small>{order.service || "Sem serviço"} • {String(order.date || "").split("-").reverse().join("/")} • {order.status}{order.tech ? ` • ${order.tech}` : ""}</small></label></li>)}</ul>
  </details>;
}
