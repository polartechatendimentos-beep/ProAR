import { agendaToday, validAgendaDate } from "./agenda-calendar.ts";
import { serviceOrderStage } from "./dashboard-order-filters.ts";
import { isWaitingOnThirdParty } from "./order-guards.ts";

type Row = Record<string, unknown>;
const str = (value: unknown) => typeof value === "string" ? value.trim() : "";
const norm = (value: unknown) => str(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const exactDate = (value: unknown) => {
  const date = str(value).slice(0, 10);
  return validAgendaDate(date) ? date : undefined;
};
const stage = (order: Row) => serviceOrderStage({status:str(order.status),date:str(order.date),tech:str(order.tech),checkInAt:str(order.checkInAt),checkOutAt:str(order.checkOutAt)});
const voidFiscal = (status: unknown) => /^(cancelad[ao]|rejeitad[ao]|erro|estornad[ao])$/.test(norm(status));
export const orderCompleted = (order: Row) => stage(order)==="Concluídas";

/** Review only: an authorized/emitted invoice is unlike a pending number or rejected document. Do not infer payment. */
export function fiscalReviewState(order: Row, fiscal: readonly Row[] = []) {
  if (!orderCompleted(order) || !str(order.id)) return "not-completed" as const;
  const docs = fiscal.filter(doc => str(doc.serviceOrderId) === str(order.id));
  const confirmed = (status: unknown) => /^(autorizad[ao]|emitid[ao]|faturad[ao])$/.test(norm(status));
  if (confirmed(order.nfseStatus) || norm(order.status) === "faturada" || norm(order.status) === "faturado" || docs.some(doc => confirmed(doc.status))) return "documented" as const;
  if (order.noCharge === true) return str(order.noChargeReason) ? "no-charge" as const : "review" as const;
  const active = (status: unknown) => /validando|transmitindo|processando|contingencia/.test(norm(status));
  if (active(order.nfseStatus) || docs.some(doc => active(doc.status))) return "processing" as const;
  if (voidFiscal(order.nfseStatus) || docs.some(doc => voidFiscal(doc.status))) return "review" as const;
  // A legacy number without an explicit fiscal status still requires reconciliation, not a new emission.
  if (str(order.invoiceNumber) || str(order.nfseNumber) || docs.some(doc => str(doc.invoiceNumber))) return "review" as const;
  return "pending" as const;
}

export type ReviewBucket = "Atrasadas" | "Sem técnico" | "Faturamento";
export type ReviewEntry = { id: string; client: string; date?: string; service: string; bucket: ReviewBucket; guidance: string; fiscalState?: ReturnType<typeof fiscalReviewState> };
export function operationalOrderReview(orders: readonly Row[], modules: Record<string, readonly Row[]>, now = new Date()): ReviewEntry[] {
  const today = agendaToday(now);
  const docs = [...(modules["Documentos Fiscais"] ?? []), ...(modules["Notas Fiscais"] ?? [])];
  const result: ReviewEntry[] = [];
  for (const order of orders) {
    const id = str(order.id); if (!id) continue;
    const row = {id, client:str(order.client) || "Cliente não informado", date:exactDate(order.date), service:str(order.service)};
    if (["Programadas","Em andamento"].includes(stage(order))) {
      if (row.date && row.date < today && !isWaitingOnThirdParty(order.status)) result.push({...row, bucket:"Atrasadas", guidance:"Confirme a execução ou revise a agenda. Mantenha aberta quando não houver comprovação."});
      const tech = norm(order.tech);
      if (!tech || /^(sem tecnico|tecnico a definir|nao definido|a definir|definir tecnico|nenhum|nao informado|-|—)$/.test(tech)) result.push({...row,bucket:"Sem técnico",guidance:"Selecione um técnico disponível e confira a data antes de salvar."});
    }
    const fiscalState=fiscalReviewState(order,docs);
    if (fiscalState === "pending" || fiscalState === "review" || fiscalState === "processing") result.push({...row,bucket:"Faturamento",fiscalState,guidance:fiscalState === "pending" ? "Conferir itens, valores, cliente e configuração fiscal antes de avançar." : fiscalState === "processing" ? "Aguarde confirmação fiscal; não emita novamente." : "Conferir situação fiscal anterior ou motivo de isenção. Não gerar documento duplicado."});
  }
  return result.sort((a,b)=>(a.date||"9999-12-31").localeCompare(b.date||"9999-12-31")||a.id.localeCompare(b.id));
}

/** Legacy balance needs review only; no financial movement is generated. Mirrors the integrity audit. */
export function legacySettlementNeedsReview(record: Row) {
  return !((Array.isArray(record.settlementHistory) && record.settlementHistory.length) || (Array.isArray(record.reversalHistory) && record.reversalHistory.length)) && (Number(record.settledValue)>0 || /^(paga|recebida)$/.test(norm(record.status)));
}
