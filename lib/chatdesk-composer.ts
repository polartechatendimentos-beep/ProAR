type ReplyEvidence = { id: string; direction: string; at: string; actor?: string; status?: string; deliveryStatus?: string };

export function latestTeamReplyDuringDraft(messages: readonly ReplyEvidence[], username: string, draftStartedAt: number) {
  return messages.findLast(message => message.direction === "out"
    && Boolean(message.actor && message.actor !== username && message.actor !== "local-assistant")
    && (message.deliveryStatus === "read" || message.deliveryStatus === "delivered"
      || (message.deliveryStatus !== "failed" && (message.status === "accepted" || message.status === "observed")))
    && Date.parse(message.at) >= draftStartedAt);
}

export function mentionsMissingAttachment(text: string) {
  const words = text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
  return /\bem anexo\b|\bseguem? (?:os? |as? )?(?:anexos?|arquivos?|documentos?|fotos?|pdfs?)\b|\b(?:anexei|anexamos)\b/.test(words);
}

const replyFields = /\[(cliente|nome|unidade|os|pendência|próxima ação|valor da visita|condições da visita)\]/giu;

export function fillReplyTemplate(text: string, data: { name?: string; unit?: string; orderId?: string }) {
  const fields: Record<string, string | undefined> = {cliente: data.name, nome: data.name, unidade: data.unit, os: data.orderId};
  return text.replace(replyFields, (token, field: string) => fields[field.toLowerCase()]?.trim() || token);
}

export function missingReplyFields(text: string) {
  return [...new Set(Array.from(text.matchAll(replyFields), match => match[1].toLowerCase()))];
}

export function formatOutgoingReply(signature: string, text: string) {
  return signature + "\n" + text.trim();
}

export function quickReplyExcerpt(text: string, start: number, end: number) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || start >= end) return "";
  // Keep a selected placeholder whole so the existing send guard can detect it.
  for (const token of text.matchAll(replyFields)) {
    const tokenEnd = token.index + token[0].length;
    if (start > token.index && start < tokenEnd) start = token.index;
    if (end > token.index && end < tokenEnd) end = tokenEnd;
  }
  return text.slice(start,end).trim();
}

const clarificationByField: Record<string,string> = {
  "serviço ou problema": "qual serviço você precisa ou o que está acontecendo com o equipamento?",
  "quando começou": "quando o problema começou?",
  "município": "em qual cidade será o atendimento?",
  "bairro": "qual é o bairro do atendimento?",
  "endereço ou nome da unidade": "qual é o endereço ou nome da unidade?",
  "sala ou setor": "em qual sala ou setor fica o aparelho?",
  "capacidade em BTUs": "qual é a capacidade do aparelho em BTUs?",
  "tubulação de cobre": "já há tubulação de cobre instalada no local?",
  "marca/modelo ou etiqueta (se disponível)": "qual é a marca e o modelo do equipamento, se estiverem disponíveis?",
};

export function clarificationQuestion(pending: readonly string[] = []) {
  for (const field of pending) {
    if (Object.hasOwn(clarificationByField,field)) return "Pode informar " + clarificationByField[field];
  }
  return "";
}
