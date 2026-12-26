import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {isCompletedMaintenanceStatus} from "./equipment-label-associations.ts";
// Itens 35 (confirmar visitas de amanhã), 209 (contrato PMOC a vencer) e 213 (venda cruzada: instalação sem PMOC).
type R = Record<string, unknown>;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const diff = (from: string, to: string) => Math.round((day(to) - day(from)) / 86_400_000);
export const addDays = (iso: string, delta: number) => new Date(day(iso) + delta * 86_400_000).toISOString().slice(0, 10);

/** Mensagem de confirmação para o cliente; quem envia é o atendente (link do WhatsApp). */
export function visitConfirmationMessage(order: R, company = "") {
  const when = `${String(order.date || "").split("-").reverse().join("/")}${order.time && !/definir/i.test(String(order.time)) ? ` às ${order.time}` : ""}`;
  return `Olá!${company ? ` Aqui é da ${company}.` : ""} Confirmando o atendimento de ${String(order.service || "manutenção").toLowerCase()} amanhã, ${when}${order.address ? `, em ${order.address}` : ""}. Podemos confirmar? Se precisar remarcar, é só responder esta mensagem.`;
}

export function tomorrowVisits<T extends R>(orders: T[], todayIso: string) {
  const tomorrow = addDays(todayIso, 1);
  return orders.filter(order => order.date === tomorrow && !/conclu|cancel/i.test(String(order.status ?? ""))).sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
}

export function pmocContractsExpiring(plans: R[], todayIso: string) {
  return plans.filter(plan => !/inativ|cancel|encerr/i.test(String(plan.status ?? "")) && /^\d{4}-\d{2}-\d{2}$/.test(String(plan.expiresAt || ""))).map(plan => ({ plan, days: diff(todayIso, String(plan.expiresAt)) })).filter(item => item.days <= 60 && item.days >= -15);
}

/** Revisão consultiva por ID. Check-out, nunca data de agendamento, comprova o registro da instalação. */
export function installationsWithConfirmedCompletion(orders:R[],plans:R[],todayIso:string,customers:R[],blockedCustomers:ReadonlySet<string>=new Set(),limit=10) {
  if(!validAgendaDate(todayIso))throw new Error("Data inválida.");
  const key=(v:unknown)=>typeof v==="string"&&v.trim()===v&&v.length<=200?v:"";
  const counts=(rows:R[])=>{const n=new Map<string,number>();for(const row of rows){const id=key(row.id);if(id)n.set(id,(n.get(id)??0)+1);}return n;};
  const orderCounts=counts(orders),customerCounts=counts(customers),blocked=new Set(blockedCustomers);
  const maintenance=new Map<string,{date:string;known:boolean}>();
  for(const plan of plans){
    const id=key(plan.customerId);
    if(id&&!/^(inativ[oa]|cancelad[oa]|encerrad[oa]|arquivad[oa])$/.test(plain(plan.status)))blocked.add(id);
  }
  const completedDay=(v:unknown):string=>{
    if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!validAgendaDate(v.slice(0,10)))return "";
    const stamp=Date.parse(v);
    return Number.isFinite(stamp)?agendaToday(new Date(stamp)):"";
  };
  const active=(status:unknown)=>/^(ativo|ativa)$/.test(plain(status));
  const activeIds=new Set(customers.flatMap(c=>{const id=key(c.id);return customerCounts.get(id)===1&&active(c.status)?[id]:[];}));
  for(const order of orders){
    const id=key(order.customerId),service=plain(order.service);
    if(!activeIds.has(id)||!/\b(manuten|limpeza|higieniz|preventiv|pmoc)/.test(service)||/^(cancelad[oa]|anulad[oa])$/.test(plain(order.status)))continue;
    const date=completedDay(order.checkOutAt),known=orderCounts.get(key(order.id))===1&&isCompletedMaintenanceStatus(order.status)&&Boolean(date&&date<=todayIso);
    const previous=maintenance.get(id);
    maintenance.set(id,{date:previous&&previous.date>date?previous.date:date,known:known&&(previous?.known??true)});
  }
  const result=new Map<string,{customerId:string;installedAt:string;orderId:string;days:number}>();
  for(const order of orders){
    const id=key(order.customerId),orderId=key(order.id),type=plain(order.serviceType),service=plain(order.service);
    if(!activeIds.has(id)||blocked.has(id)||orderCounts.get(orderId)!==1||!isCompletedMaintenanceStatus(order.status))continue;
    if(!/^instalacao(?: |$)/.test(type||service)||/desinstal|retirad|remocao/.test(service))continue;
    const date=completedDay(order.checkOutAt),days=date?diff(date,todayIso):-1,other=maintenance.get(id);
    if(days<30||days>365||other&&(!other.known||other.date>=date))continue;
    const previous=result.get(id);
    if(!previous||previous.installedAt<date||previous.installedAt===date&&orderId<previous.orderId)result.set(id,{customerId:id,installedAt:date,orderId,days});
  }
  return [...result.values()].sort((a,b)=>b.days-a.days||a.orderId.localeCompare(b.orderId)).slice(0,Math.min(50,Math.max(0,limit)));
}
/** Clientes com instalação concluída entre 30 e 365 dias atrás, sem plano PMOC e sem manutenção depois. */
export function installationsWithoutMaintenance(orders: R[], plans: R[], todayIso: string, limit = 10) {
  const withPlan = new Set(plans.filter(plan => !/inativ|cancel/i.test(String(plan.status ?? ""))).flatMap(plan => [String(plan.customerId || ""), plain(plan.client)]).filter(Boolean));
  const result = new Map<string, { client: string; customerId?: string; installedAt: string; orderId: string; days: number }>();
  for (const order of orders) {
    if (!/conclu/i.test(String(order.status ?? "")) || !/instala/i.test(plain(order.service))) continue;
    const date = String(order.date || ""), days = /^\d{4}-\d{2}-\d{2}$/.test(date) ? diff(date, todayIso) : -1;
    if (days < 30 || days > 365) continue;
    const key = String(order.customerId || plain(order.client));
    if ((order.customerId && withPlan.has(String(order.customerId))) || withPlan.has(plain(order.client))) continue;
    const later = orders.some(other => other !== order && (String(other.customerId || plain(other.client)) === key) && String(other.date || "") > date && /manuten|limpeza|higieniz|preventiv/i.test(plain(other.service)) && !/cancel/i.test(String(other.status ?? "")));
    if (later) continue;
    const current = result.get(key);
    if (!current || current.installedAt < date) result.set(key, { client: String(order.client || ""), customerId: order.customerId ? String(order.customerId) : undefined, installedAt: date, orderId: String(order.id || ""), days });
  }
  return [...result.values()].sort((a, b) => b.days - a.days).slice(0, limit);
}
