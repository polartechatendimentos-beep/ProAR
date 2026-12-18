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
