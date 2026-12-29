import { installationsWithoutMaintenance, pmocContractsExpiring } from "./commercial-opportunities.ts";
import { weeklyRevenueDrop } from "./demand-trends.ts";
import { deriveWorkforceExceptions } from "./workforce-exceptions.ts";
import { budgetExpiry } from "./budget-insights.ts";
import { duplicateOrderItems } from "./order-guards.ts";
import { purchaseHasStockLink, saleHasFinanceLink } from "./operational-links.ts";
import { agendaToday } from "./agenda-calendar.ts";
import { operationalVisitIssue } from "./operational-follow-through.ts";
import { certificateHealth, brazilDay, type ProcurementData } from "./procurement-readiness.ts";

/** Datas ISO (aaaa-mm-dd) aparecem para o usuário como dd/mm/aaaa. */
const brDate = (value?: string | null) => {
  const raw = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw.split("-").reverse().join("/") : String(value || "");
};
export type OperationalActionTone = "blue" | "amber" | "red";

export type OperationalAction = {
  id: string;
  title: string;
  detail: string;
  module: string;
  tone: OperationalActionTone;
  priority: 1 | 2 | 3;
  category: "OS" | "Financeiro" | "Estoque" | "PMOC" | "Fiscal" | "Compras" | "Comercial" | "Aprovação" | "Operação" | "Equipe";
  dueDate?: string;
  recordId?: string;
};

type GenericRecord = Record<string, unknown>;
type WorkflowSuggestion = {
  id:string; title:string; detail:string; module:string; priority:1|2|3; sourceId:string;
};

function deriveWorkflowSuggestions(serviceOrders: GenericRecord[], modules: Record<string, GenericRecord[]>): WorkflowSuggestion[] {
  const items:WorkflowSuggestion[]=[];
  for(const budget of modules.Orçamentos||[]){
    const status=String(budget.status||"");
    if(/aprovad/i.test(status)&&!/convertid/i.test(status)) items.push({id:`wf-budget-${budget.id}`,title:`Orçamento aprovado aguardando conversão • ${budget.name||budget.id}`,detail:"Converta para venda ou ordem de serviço para continuar o fluxo.",module:"Orçamentos",priority:2,sourceId:String(budget.id||"")});
  }
  for(const order of serviceOrders||[]){
    if(order.noCharge!==true&&/conclu[ií]d/i.test(String(order.status||""))&&!/^(autorizada|emitida|cancelada)$/i.test(String(order.nfseStatus||"").trim())) items.push({id:`wf-os-fiscal-${order.id}`,title:`OS concluída aguardando faturamento • ${order.id}`,detail:[order.client,"Preparar documento fiscal e financeiro"].filter(Boolean).join(" • "),module:"Fiscal",priority:2,sourceId:String(order.id||"")});
  }
  for(const purchase of modules.Compras||[]){
    if(/recebid|conclu[ií]d/i.test(String(purchase.status||""))&&!purchaseHasStockLink(purchase,modules)) items.push({id:`wf-purchase-stock-${purchase.id}`,title:`Compra recebida sem entrada de estoque • ${purchase.name||purchase.id}`,detail:"Confirme a entrada física para atualizar estoque e rastreabilidade.",module:"Estoque",priority:1,sourceId:String(purchase.id||"")});
  }
  for(const sale of modules.Vendas||[]){
    if(/confirmad|conclu[ií]d/i.test(String(sale.status||""))&&!saleHasFinanceLink(sale,modules)) items.push({id:`wf-sale-finance-${sale.id}`,title:`Venda sem vínculo financeiro • ${sale.name||sale.id}`,detail:"Gerar ou vincular o título financeiro da venda.",module:"Financeiro",priority:1,sourceId:String(sale.id||"")});
  }
  return items;
}

function dateOnly(value: unknown) {
  if (!value) return "";
  const raw = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0];
  if (iso) return iso;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(raw);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : "";
}

function daysBetween(from: string, to: string) {
  const a = new Date(`${from}T12:00:00`).getTime();
  const b = new Date(`${to}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

function text(record: GenericRecord) {
  return [
    record.status,
    record.description,
    record.name,
    record.category,
    record.reminderStatus,
    record.nfseStatus,
  ].filter(Boolean).join(" ");
}

function outstanding(record: GenericRecord) {
  const value = Number(record.value || 0);
  const settled = Number(record.settledValue || 0);
  return Math.max(0, value - settled);
}

function actionKey(item: OperationalAction) {
  return `${item.category}:${item.recordId || item.id}:${item.module}`;
}

export function deriveOperationalActions(
  serviceOrders: GenericRecord[],
  modules: Record<string, GenericRecord[]>,
  now = new Date(),
): OperationalAction[] {
  const today = agendaToday(now);
  const actions: OperationalAction[] = [];
  for (const record of modules["Documentação / Habilitação"] || []) {
    const data=record.procurement as ProcurementData | undefined;
    if(data?.type!=="certificate" || ["Inativo","Cancelado"].includes(String(record.status||""))) continue;
    const health=certificateHealth(data,brazilDay(now));
    if(health.level==="ok") continue;
    actions.push({id:`certificate-${record.id}`,title:`Certidão ${data.kind||"de habilitação"} • ${health.label}`,detail:String(record.name||record.id),module:"Licitações",tone:health.level==="critical"?"red":"amber",priority:health.level==="critical"?1:2,category:"Operação",dueDate:data.expiresAt,recordId:String(record.id)});
  }


  // Item 209: contrato PMOC vencendo em 60 dias (ou vencido há até 15).
  for (const { plan, days } of pmocContractsExpiring(modules.PMOC || [], today)) {
    actions.push({ id: `pmoc-contract-${plan.id}`, title: `${days < 0 ? "Contrato PMOC vencido" : `Contrato PMOC vence em ${days} dia${days === 1 ? "" : "s"}`} • ${plan.client || plan.name || plan.id}`, detail: `Fim em ${String(plan.expiresAt).split("-").reverse().join("/")}. Envie a proposta de renovação.`, module: "PMOC e conformidade", tone: days <= 15 ? "red" : "amber", priority: days <= 15 ? 1 : 2, category: "Comercial", dueDate: String(plan.expiresAt), recordId: String(plan.id) });
  }
  // Item 213: instalação sem contrato de manutenção.
  for (const item of installationsWithoutMaintenance(serviceOrders, modules.PMOC || [], today, 5)) {
    actions.push({ id: `cross-sell-${item.orderId}`, title: `Ofereça manutenção • ${item.client}`, detail: `Instalação concluída em ${item.installedAt.split("-").reverse().join("/")} (${item.days} dias) sem PMOC nem manutenção depois.`, module: "Clientes", tone: "blue", priority: 3, category: "Comercial", recordId: item.customerId || item.orderId });
  }
  // Item 382: queda forte da receita lançada na semana.
  const revenueDrop = weeklyRevenueDrop(modules.Financeiro || [], today);
  if (revenueDrop) actions.push({ id: "revenue-weekly-drop", title: `Receita da semana ${revenueDrop.drop}% abaixo da média`, detail: `R$ ${revenueDrop.current.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} lançados nesta semana contra média de R$ ${revenueDrop.average.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} nas 8 anteriores. Confira OS concluídas sem cobrança e orçamentos parados.`, module: "Financeiro", tone: "amber", priority: 2, category: "Financeiro", recordId: "revenue-weekly-drop" });
  // Item 349: NRs, ASO e CNH vencendo em 30 dias ou vencidas.
  for (const item of deriveWorkforceExceptions(modules["Funcionários"] || [], [], now)) {
    if (!item.id.startsWith("doc-")) continue;
    actions.push({ id: item.id, title: `${item.title} • ${item.employee}`, detail: item.detail, module: "Funcionários", tone: item.severity === "critical" ? "red" : "amber", priority: item.severity === "critical" ? 1 : 2, category: "Equipe", recordId: item.id });
  }
  for (const order of serviceOrders || []) {
    const status = String(order.status || "");
    // Item 1: OS concluída sem serviço e sem valor nunca vira cobrança sozinha.
    if (/conclu[ií]da/i.test(status) && !order.certameId && order.noCharge !== true && !/emitid|autorizad/i.test(String(order.nfseStatus || ""))
      && !(modules.Financeiro || []).some(row => row.serviceOrderId === order.id && Number(row.value || 0) > 0)
      && !(Array.isArray(order.catalogItems) && order.catalogItems.length) && !(Array.isArray(order.contractItems) && order.contractItems.length)
      && !(Number(order.total || order.nfseValue || 0) > 0)) {
      actions.push({ id:`order-no-value-${order.id}`, title:`OS concluída sem serviço nem valor • ${order.id}`, detail:[order.client, order.service, "Lance o serviço ou marque como sem cobrança"].filter(Boolean).join(" • "), module:"Ordens de serviço", tone:"red", priority:1, category:"Financeiro", recordId:String(order.id || "") });
    }
    // Item 6: mesmo item lançado duas vezes.
    const duplicated = duplicateOrderItems(order);
    if (duplicated.length && !/cancelad/i.test(status)) {
      actions.push({ id:`order-duplicate-${order.id}`, title:`Item repetido na OS • ${order.id}`, detail:`${duplicated.join(", ")} aparece mais de uma vez. Confira antes de cobrar.`, module:"Ordens de serviço", tone:"amber", priority:2, category:"Financeiro", recordId:String(order.id || "") });
    }
    const quoteHandoff = order.diagnosticQuoteHandoff && typeof order.diagnosticQuoteHandoff === "object" ? order.diagnosticQuoteHandoff as GenericRecord : null;
    const purchaseHandoff = order.diagnosticPurchaseHandoff && typeof order.diagnosticPurchaseHandoff === "object" ? order.diagnosticPurchaseHandoff as GenericRecord : null;
    if (quoteHandoff && !/conclu[ií]d|convertid|cancelad/i.test(String(quoteHandoff.status || ""))) {
      actions.push({
        id:`diagnostic-quote-${order.id}`,
        title:`Preparar orçamento do diagnóstico • ${order.id}`,
        detail:[order.client, order.service, quoteHandoff.status || "Pendente de revisão"].filter(Boolean).join(" • "),
        module:"Orçamentos",
        tone:"amber",
        priority:2,
        category:"Comercial",
        recordId:String(order.id || ""),
      });
    }
    if (purchaseHandoff && !/conclu[ií]d|solicitad|convertid|cancelad/i.test(String(purchaseHandoff.status || ""))) {
      const items = Array.isArray(purchaseHandoff.items) ? purchaseHandoff.items.length : 0;
      actions.push({
        id:`diagnostic-purchase-${order.id}`,
        title:`Material sugerido pelo diagnóstico • ${order.id}`,
        detail:[order.client, items ? `${items} item(ns) para revisar` : "Revisar material sugerido"].filter(Boolean).join(" • "),
        module:"Compras",
        tone:"amber",
        priority:2,
        category:"Compras",
        recordId:String(order.id || ""),
      });
    }
    if (/conclu[ií]d|cancelad/i.test(status)) continue;
    const orderDate = dateOnly(order.date);
    const visitIssue = operationalVisitIssue({...order,date:orderDate}, now);
    if (visitIssue && order.id) {
      actions.push({
        id: `os-${visitIssue}-${order.id}`, recordId: String(order.id), category: "OS",
        title: `${visitIssue === "parts" ? "OS aguardando peça ou material" : "Visita de hoje sem técnico"} • ${order.id}`,
        detail: [order.client, order.service, order.time].filter(Boolean).join(" • "),
        module: "Ordens de serviço", tone: visitIssue === "parts" ? "amber" : "red", priority: visitIssue === "parts" ? 2 : 1,
        dueDate: orderDate || undefined,
      });
      if (visitIssue === "unassigned" || (orderDate && orderDate <= today)) continue;
    }
    if (orderDate && orderDate < today) {
      actions.push({
        id: `os-overdue-${order.id}`,
        title: `OS atrasada • ${order.id}`,
        detail: [order.client, order.service, brDate(orderDate)].filter(Boolean).join(" • "),
        module: "Ordens de serviço",
        tone: "red",
        priority: 1,
        category: "OS",
        dueDate: orderDate,
        recordId: String(order.id || ""),
      });
      continue;
    }
    if (orderDate === today) {
      actions.push({
        id: `os-today-${order.id}`,
        title: `Atendimento de hoje • ${order.id}`,
        detail: [order.time || "Horário a definir", order.client, order.service].filter(Boolean).join(" • "),
        module: "Agenda",
        tone: "blue",
        priority: 2,
        category: "OS",
        dueDate: orderDate,
        recordId: String(order.id || ""),
      });
    }
    if (/rejeitad|erro/i.test(String(order.nfseStatus || ""))) {
      actions.push({
        id: `fiscal-os-${order.id}`,
        title: `Documento fiscal com erro • ${order.id}`,
        detail: [order.client, order.nfseStatus].filter(Boolean).join(" • "),
        module: "Financeiro",
        tone: "red",
        priority: 1,
        category: "Fiscal",
        recordId: String(order.id || ""),
      });
    } else if (/conting[eê]ncia|pendente|validando|transmitindo|processando/i.test(String(order.nfseStatus || ""))) {
      actions.push({
        id: `fiscal-os-${order.id}`,
        title: `Documento fiscal pendente • ${order.id}`,
        detail: [order.client, order.nfseStatus].filter(Boolean).join(" • "),
        module: "Financeiro",
        tone: "amber",
        priority: 2,
        category: "Fiscal",
        recordId: String(order.id || ""),
      });
    }
  }

  for (const [module, records] of Object.entries(modules || {})) {
    for (const record of records || []) {
      const recordText = text(record);
      const recordId = String(record.id || "");
      const dueDate = dateOnly(record.dueDate || record.date || record.firstDueDate);
      const maintenanceDate = dateOnly(record.nextMaintenanceDate || record.reviewDate);
      const current = Number(record.stockCurrent);
      const minimum = Number(record.stockMin);

      if (module === "Financeiro" && !/Paga|Recebida|Cancelad/i.test(String(record.status || "")) && outstanding(record) > 0) {
        if (dueDate && dueDate < today) {
          actions.push({
            id: `finance-overdue-${recordId}`,
            title: `Título vencido • ${record.name || recordId}`,
            detail: [record.client, brDate(dueDate), `Saldo R$ ${outstanding(record).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`].filter(Boolean).join(" • "),
            module: "Financeiro",
            tone: "red",
            priority: 1,
            category: "Financeiro",
            dueDate,
            recordId,
          });
        } else if (dueDate && daysBetween(today, dueDate) >= 0 && daysBetween(today, dueDate) <= 3) {
          actions.push({
            id: `finance-due-${recordId}`,
            title: `Título vence em breve • ${record.name || recordId}`,
            detail: [record.client, brDate(dueDate), `Saldo R$ ${outstanding(record).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`].filter(Boolean).join(" • "),
            module: "Financeiro",
            tone: "amber",
            priority: 2,
            category: "Financeiro",
            dueDate,
            recordId,
          });
        }
      }

      if ((module === "Produtos" || module === "Estoque") && Number.isFinite(current) && Number.isFinite(minimum) && minimum >= 0 && current <= minimum) {
        actions.push({
          id: `stock-${recordId}`,
          title: current <= 0 ? `Sem estoque • ${record.name || recordId}` : `Estoque baixo • ${record.name || recordId}`,
          detail: `Atual: ${current} • Mínimo: ${minimum}`,
          module: "Estoque",
          tone: current <= 0 ? "red" : "amber",
          priority: current <= 0 ? 1 : 2,
          category: "Estoque",
          recordId,
        });
      }

      // Item 82: garantia da instalação perto de acabar — momento de oferecer contrato de manutenção.
      if (module === "Equipamentos" && record.installationDate && Number(record.warrantyMonths) > 0 && !/inativ|baixad|descart/i.test(String(record.status || ""))) {
        const start = new Date(`${String(record.installationDate).slice(0, 10)}T12:00:00Z`);
        if (Number.isFinite(start.getTime())) {
          start.setUTCMonth(start.getUTCMonth() + Number(record.warrantyMonths));
          const end = start.toISOString().slice(0, 10);
          const days = daysBetween(today, end);
          if (days <= 30 && days >= -15) actions.push({ id: `warranty-${recordId}`, title: `${days < 0 ? "Garantia encerrada" : `Garantia termina em ${days} dia${days === 1 ? "" : "s"}`} • ${record.name || record.serialNumber || recordId}`, detail: [record.client, `Fim: ${end.split("-").reverse().join("/")}`, "Ofereça contrato de manutenção"].filter(Boolean).join(" • "), module: "Equipamentos", tone: "amber", priority: 3, category: "Comercial", dueDate: end, recordId });
        }
      }
      if ((module === "Equipamentos" || module === "PMOC") && maintenanceDate) {
        const days = daysBetween(today, maintenanceDate);
        if (days < 0) {
          actions.push({
            id: `pmoc-overdue-${recordId}`,
            title: `Manutenção vencida • ${record.name || record.serialNumber || recordId}`,
            detail: [record.client, brDate(maintenanceDate)].filter(Boolean).join(" • "),
            module: "PMOC e conformidade",
            tone: "red",
            priority: 1,
            category: "PMOC",
            dueDate: maintenanceDate,
            recordId,
          });
        } else if (days <= 30) {
          actions.push({
            id: `pmoc-upcoming-${recordId}`,
            title: `Manutenção próxima • ${record.name || record.serialNumber || recordId}`,
            detail: [record.client, brDate(maintenanceDate), `${days} dia(s)`].filter(Boolean).join(" • "),
            module: "PMOC e conformidade",
            tone: "amber",
            priority: 2,
            category: "PMOC",
            dueDate: maintenanceDate,
            recordId,
          });
        }
      }

      if (module === "Aprovações" && record.status === "Pendente") {
        actions.push({
          id: `approval-${recordId}`,
          title: `Aprovação pendente • ${record.name || recordId}`,
          detail: [record.sourceModule, record.reason, record.value ? `R$ ${Number(record.value).toLocaleString("pt-BR",{minimumFractionDigits:2})}` : ""].filter(Boolean).join(" • "),
          module: "Aprovações",
          tone: "red",
          priority: 1,
          category: "Aprovação",
          recordId,
        });
      }

      if (module === "Compras" && /aguardando|pendente|atras|parcial/i.test(recordText)) {
        // Compra parada há mais de 7 dias sobe para crítica (a NF-e 22147 ficou de maio a dezembro aguardando).
        const purchaseDate = dateOnly(record.updatedAt || record.createdAt || record.date);
        const purchaseAge = purchaseDate ? daysBetween(purchaseDate, today) : 0;
        const stalled = purchaseAge > 7;
        actions.push({
          id: `purchase-${recordId}`,
          title: record.name ? String(record.name) : `Compra ${recordId}`,
          detail: [record.client, record.status || "Compra pendente", stalled && `parada há ${purchaseAge} dias`].filter(Boolean).join(" • "),
          module: "Compras",
          tone: /atras|venc/i.test(recordText) || stalled ? "red" : "amber",
          priority: /atras|venc/i.test(recordText) || stalled ? 1 : 2,
          category: "Compras",
          dueDate: dueDate || undefined,
          recordId,
        });
      }

      if (module === "Orçamentos" && /enviado|aguardando|pendente|retorno/i.test(recordText)) {
        const created = dateOnly(record.createdAt || record.date);
        const age = created ? daysBetween(created, today) : 0;
        if (!created || age >= 2) actions.push({
          id: `commercial-${recordId}`,
          title: `Follow-up de orçamento • ${record.name || recordId}`,
          detail: [record.client, record.status || "Aguardando retorno", created && `${age} dia(s)`, budgetExpiry(record, today)?.label].filter(Boolean).join(" • "),
          module: "Orçamentos",
          tone: age >= 7 ? "red" : "amber",
          priority: age >= 7 ? 1 : 3,
          category: "Comercial",
          dueDate: created || undefined,
          recordId,
        });
      }

      if (/rejeitad|erro fiscal/i.test(recordText)) {
        actions.push({
          id: `fiscal-record-${module}-${recordId}`,
          title: `Pendência fiscal • ${record.name || recordId}`,
          detail: [module, record.status || record.description].filter(Boolean).join(" • "),
          module: "Financeiro",
          tone: "red",
          priority: 1,
          category: "Fiscal",
          recordId,
        });
      } else if (/aguardando|pendente|venc|atras|baixo estoque|sem estoque/i.test(recordText) && !["Financeiro", "Compras", "Orçamentos", "Produtos", "Estoque"].includes(module)) {
        actions.push({
          id: `generic-${module}-${recordId}`,
          title: record.name ? String(record.name) : recordId,
          detail: [module, record.status || "Próxima ação necessária"].filter(Boolean).join(" • "),
          module,
          tone: /venc|atras|sem estoque/i.test(recordText) ? "red" : "amber",
          priority: /venc|atras|sem estoque/i.test(recordText) ? 1 : 3,
          category: "Operação",
          dueDate: dueDate || undefined,
          recordId,
        });
      }
    }
  }

  for (const suggestion of deriveWorkflowSuggestions(serviceOrders, modules)) {
    actions.push({
      id:suggestion.id,
      title:suggestion.title,
      detail:suggestion.detail,
      module:suggestion.module,
      tone:suggestion.priority===1?"red":"amber",
      priority:suggestion.priority,
      category:"Operação",
      recordId:suggestion.sourceId,
    });
  }

  const unique = new Map<string, OperationalAction>();
  for (const item of actions) {
    const key = actionKey(item);
    const previous = unique.get(key);
    if (!previous || item.priority < previous.priority) unique.set(key, item);
  }

  return [...unique.values()].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return a.title.localeCompare(b.title, "pt-BR");
  });
}

/** Shared operational queue for both dashboard and pending center. */
export function accessibleOperationalActions(orders:Record<string,unknown>[],modules:Record<string,Record<string,unknown>[]>,extra:readonly OperationalAction[]=[],canNavigate?:(module:string)=>boolean,now=new Date()){
 const seen=new Set<string>();
 return [...extra,...deriveOperationalActions(orders,modules,now)].filter(item=>{
  if(seen.has(item.id)||canNavigate&&!canNavigate(item.module))return false;
  seen.add(item.id);return true;
 });
}

export function summarizeOperationalActions(actions: OperationalAction[]) {
  return actions.reduce((summary, item) => {
    summary.total += 1;
    if (item.priority === 1) summary.critical += 1;
    else if (item.priority === 2) summary.attention += 1;
    else summary.followUp += 1;
    summary.byCategory[item.category] = (summary.byCategory[item.category] || 0) + 1;
    return summary;
  }, { total: 0, critical: 0, attention: 0, followUp: 0, byCategory: {} as Record<string, number> });
}

/** Alerta do certificado digital A1: aparece 30 dias antes do vencimento (crítico nos últimos 7 dias). */
export function fiscalCertificateAction(certificate: { validTo?: string; fileName?: string } | null | undefined, now = new Date()): OperationalAction | null {
  const validTo = certificate?.validTo ? new Date(certificate.validTo) : null;
  if (!validTo || Number.isNaN(validTo.getTime())) return null;
  const days = Math.ceil((validTo.getTime() - now.getTime()) / 86400000);
  if (days > 30) return null;
  const dueDate = validTo.toISOString().slice(0, 10);
  const when = validTo.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return {
    id: "fiscal-certificate-a1",
    title: days <= 0 ? "Certificado digital A1 vencido" : `Certificado digital A1 vence em ${days} dia${days === 1 ? "" : "s"}`,
    detail: days <= 0
      ? `Venceu em ${when}. A emissão de notas fica bloqueada até importar o novo certificado em Configurações > Fiscal.`
      : `Vence em ${when}. Renove com a certificadora e importe o novo arquivo em Configurações > Fiscal para não parar a emissão de notas.`,
    module: "Configurações",
    tone: days <= 7 ? "red" : "amber",
    priority: days <= 7 ? 1 : 2,
    category: "Fiscal",
    dueDate,
    recordId: "fiscal-certificate-a1",
  };
}
