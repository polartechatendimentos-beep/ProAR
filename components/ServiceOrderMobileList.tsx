import type { ReactNode } from "react";
import { CalendarDays, ChevronRight, Ellipsis, UserRound } from "lucide-react";

type OrderSummary = {
  id: string;
  client: string;
  unit: string;
  service: string;
  tech: string;
  date: string;
  time: string;
  status: string;
  tone: string;
};

export function serviceOrderListDate(date: string, time: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : "";
  return [day, time].filter(Boolean).join(" às ") || "Sem data agendada";
}

export function ServiceOrderMobileList<T extends OrderSummary>({orders, onOpen, renderActions}: {
  orders: T[];
  onOpen: (order: T) => void;
  renderActions: (order: T) => ReactNode;
}) {
  return <ul className="os-mobile-list" aria-label="Lista de ordens de serviço">
    {orders.map(order => <li className="os-mobile-card" key={order.id}>
      <button type="button" className="os-mobile-open" onClick={() => onOpen(order)} aria-label={`Abrir ${order.id} de ${order.client}`}>
        <span className="os-mobile-card-head">
          <b>{order.id}</b>
          <span className={`status ${order.tone}`}><i aria-hidden="true"/>{order.status}</span>
        </span>
        <strong>{order.client}</strong>
        {order.unit && <span className="os-mobile-unit">{order.unit}</span>}
        {order.service && <span className="os-mobile-service">{order.service}</span>}
        <span className="os-mobile-meta">
          <span><CalendarDays size={14} aria-hidden="true"/>{serviceOrderListDate(order.date, order.time)}</span>
          <span><UserRound size={14} aria-hidden="true"/>{order.tech || "Sem técnico"}</span>
        </span>
        <ChevronRight className="os-mobile-arrow" size={18} aria-hidden="true"/>
      </button>
      <details className="os-mobile-actions">
        <summary aria-label={`Mais ações para ${order.id}`}><Ellipsis size={19} aria-hidden="true"/><span>Mais ações</span></summary>
        {renderActions(order)}
      </details>
    </li>)}
  </ul>;
}
