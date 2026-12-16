// Regras de proteção das OS (Lote E: itens 1, 3 e 6).

const plain = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** OS parada por terceiros (peça, material, aprovação, retorno, assinatura ou cliente): não conta como atraso da equipe. */
export function isWaitingOnThirdParty(status: unknown) {
  return /aguardando (peca|material|aprovacao|retorno|assinatura|cliente)/.test(plain(status));
}

type OrderLike = { status?: unknown; total?: unknown; nfseValue?: unknown; catalogItems?: unknown; contractItems?: unknown; certameId?: unknown; noCharge?: unknown; noChargeReason?: unknown };

/** Item 1: concluir exige serviço lançado ou valor; garantia/retorno sem cobrança precisa de motivo. */
export function orderCompletionProblem(order: OrderLike, before?: OrderLike | null): string | null {
  const concluded = /conclu[ií]da/i.test(String(order.status || ""));
  if (!concluded || /conclu[ií]da/i.test(String(before?.status || ""))) return null;
  if (order.certameId) return null;
  const hasItems = (Array.isArray(order.catalogItems) && order.catalogItems.length > 0) || (Array.isArray(order.contractItems) && order.contractItems.length > 0);
  const value = Number(order.total || order.nfseValue || 0);
  if (hasItems || value > 0) return null;
  if (order.noCharge === true) return String(order.noChargeReason || "").trim().length >= 5 ? null : "Informe o motivo da OS sem cobrança (garantia, retorno, cortesia) com ao menos 5 letras.";
  return "Lance ao menos um serviço ou o valor antes de concluir a OS. Se for garantia ou retorno sem cobrança, marque \"Sem cobrança\" e informe o motivo.";
}

/** Item 6: o mesmo serviço ou produto lançado mais de uma vez na OS. */
export function duplicateOrderItems(order: { catalogItems?: unknown }): string[] {
  const items = Array.isArray(order.catalogItems) ? order.catalogItems as { id?: unknown; name?: unknown }[] : [];
  const seen = new Map<string, number>();
  for (const item of items) { const key = String(item.id || item.name || ""); if (key) seen.set(key, (seen.get(key) || 0) + 1); }
  return items.filter((item, index) => { const key = String(item.id || item.name || ""); return (seen.get(key) || 0) > 1 && items.findIndex(other => String(other.id || other.name || "") === key) === index; }).map(item => String(item.name || item.id));
}
