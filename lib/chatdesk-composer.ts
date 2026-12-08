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

const replyFields = /\[(cliente|nome|unidade|os|pendência|próxima ação)\]/giu;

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
