import {annualMaintenanceVisit} from "@/lib/private-maintenance-visit-display";
import {OrderListAmount} from "./OrderListAmount";
import { matchesServiceOrderFilter } from "@/lib/dashboard-order-filters";
import { orderVisualTone } from "@/lib/proar-visual-status";
import { orderCardNextStep } from "@/lib/order-card-next-step";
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
  total?:number;nfseValue?:number;nfseStatus?:string;noCharge?:boolean;certameId?:string;fieldBilling?:unknown;contractId?:string;privateMaintenanceActivationId?:string;privateMaintenancePlanId?:string;privateMaintenanceDraftId?:string;privateMaintenanceVisitKey?:string;privateMaintenanceTargetDate?:string;
};

export function serviceOrderListDate(date: string, time: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : "";
  return [day, time].filter(Boolean).join(" às ") || "Sem data agendada";
}

function orderStatusStyle(value: string) {
  const status = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/cancelad/.test(status)) return "cancelled";
  if (/concluid|finalizad|faturad|encerrad/.test(status)) return "complete";
  if (/aguard|pendent|atrasad|pausad|bloquead/.test(status)) return "pending";
  if (/andamento|(?:em |na )rota|a caminho|check.?in|execuc|em atendimento/.test(status)) return "active";
  if (/agendad|programad|confirmad/.test(status)) return "scheduled";
  return "neutral";
}

export function ServiceOrderMobileList<T extends OrderSummary>({orders, today, onOpen, renderActions,showAmount=false}: {
  orders: T[];
  showAmount?:boolean;
  today: string;
  onOpen: (order: T) => void;
  renderActions: (order: T) => ReactNode;
}) {
  return <ul className="os-mobile-list" aria-label="Lista de ordens de serviço">
    {orders.map(order => {
      const next = orderCardNextStep(order);
      const annual=annualMaintenanceVisit(order);
      const tone = orderVisualTone(order.status);
      const overdue = matchesServiceOrderFilter(order, "Atrasadas", today);
      const scheduledToday = !overdue && matchesServiceOrderFilter(order, "Hoje", today);
      return <li className="os-mobile-card" data-proar-tone={tone} key={order.id}>
      <button type="button" className="os-mobile-open" onClick={() => onOpen(order)} aria-label={`Abrir ${order.id} de ${order.client}. Situação: ${order.status || "Sem situação"}${overdue ? ". Atrasada." : ""}`}>
        <span className="os-mobile-card-head">
          <strong className="os-mobile-client">{order.client || "Cliente não informado"}</strong>
          <span className="os-mobile-state" data-state={orderStatusStyle(order.status || "")} data-proar-tone={tone}><i aria-hidden="true"/>{order.status || "Sem situação"}</span>
        </span>
        {order.service && <span className="os-mobile-service">{order.service}</span>}{annual&&<span className="os-mobile-unit">{annual.label} · Alvo {annual.targetLabel}</span>}
        {order.unit && !/^unidade principal$/i.test(order.unit.trim()) && <span className="os-mobile-unit">{order.unit}</span>}
        <span className="os-mobile-meta">
          <span className="os-mobile-date" data-proar-tone={overdue ? "rose" : "cyan"}>
            <CalendarDays size={14} aria-hidden="true"/>{serviceOrderListDate(order.date, order.time)}
            {overdue && <b className="os-mobile-deadline-label">Atrasada</b>}
            {scheduledToday && <b className="os-mobile-deadline-label">Hoje</b>}
          </span>
          <span className="os-mobile-tech" data-proar-tone={order.tech ? "violet" : "amber"}><UserRound size={14} aria-hidden="true"/>{order.tech || "Sem técnico"}</span>
          <span className="os-mobile-id" data-proar-tone="neutral">{order.id}</span>
        </span>
        {showAmount&&<OrderListAmount order={order}/>}
        {next&&<span className="os-mobile-next-step"><strong>Próximo passo:</strong> {next}</span>}
        <ChevronRight className="os-mobile-arrow" size={18} aria-hidden="true"/>
      </button>
      <details className="os-mobile-actions">
        <summary aria-label={`Mais ações para ${order.id}`}><Ellipsis size={19} aria-hidden="true"/><span>Mais ações</span></summary>
        {renderActions(order)}
      </details>
    </li>;})}
  </ul>;
}
