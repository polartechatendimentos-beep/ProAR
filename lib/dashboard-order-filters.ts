import { isWaitingOnThirdParty } from "./order-guards.ts";
import { agendaDates, validAgendaDate } from "./agenda-calendar.ts";

type Order = {status:string;date:string;tech:string;checkInAt?:string;checkOutAt?:string};
export type DashboardOrderFilter = "Em aberto" | "Em andamento" | "Concluídas" | "Atrasadas";
export type DashboardOrderScope = { filters: DashboardOrderFilter; today:string; since:string; technician:string; status:string };

export function serviceOrderStage(order:Order) {
  const status=String(order.status||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  if (/cancelad/.test(status)) return "Canceladas";
  if (/concluid|finalizad|encerrad|faturad/.test(status)) return "Concluídas";
  if (/andamento|em rota|a caminho|check.?in|atendimento|execucao|aguardando material|aguardando peca/.test(status) || Boolean(order.checkInAt&&!order.checkOutAt)) return "Em andamento";
  return "Programadas";
}

export function dashboardOrderPeriodStart(today:string,period:string) {
  if (period==="Hoje") return today;
  if (period==="Semana") return agendaDates(today,"Semana")[0] ?? today;
  if (period==="Ano") return today.slice(0,4)+"-01-01";
  return today.slice(0,7)+"-01";
}

export function matchesServiceOrderFilter(order:Order,filter:string,today:string) {
  const stage=serviceOrderStage(order);
  const open=stage==="Programadas" || stage==="Em andamento";
  if(filter==="Atrasadas") return open && !isWaitingOnThirdParty(order.status) && validAgendaDate(order.date) && order.date<today;
  if(filter==="Aguardando terceiros") return open && isWaitingOnThirdParty(order.status);
  if(filter==="Hoje") return open && order.date===today;
  if(filter==="Em aberto") return open;
  if(filter==="Todas") return true;
  return stage===filter;
}

export function matchesDashboardOrderScope(order:Order,scope:DashboardOrderScope) {
  return (scope.technician==="Todos" || order.tech===scope.technician)
    && (scope.status==="Todos" || order.status===scope.status)
    && (scope.filters==="Atrasadas" ? !isWaitingOnThirdParty(order.status) : true) && (scope.filters==="Atrasadas" || (validAgendaDate(order.date) && order.date>=scope.since && order.date<=scope.today))
    && matchesServiceOrderFilter(order,scope.filters,scope.today);
}
