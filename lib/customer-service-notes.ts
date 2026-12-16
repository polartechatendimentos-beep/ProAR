// Itens 335 (preferência de contato), 336 (acesso ao local) e 339 (tags livres).
export type CustomerServiceNotes = { accessNotes?: string; contactChannel?: string; contactWindow?: string; tags?: string[] };
export const CONTACT_CHANNELS = ["WhatsApp", "Ligação", "E-mail", "Qualquer um"] as const;

export function normalizeTags(input: string | string[]) {
  const list = Array.isArray(input) ? input : String(input || "").split(/[,;\n]/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of list) {
    const tag = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 30);
    const key = tag.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key); result.push(tag);
    if (result.length >= 12) break;
  }
  return result;
}

export function sanitizeServiceNotes(input: CustomerServiceNotes): CustomerServiceNotes {
  const channel = CONTACT_CHANNELS.includes(String(input.contactChannel || "") as typeof CONTACT_CHANNELS[number]) ? String(input.contactChannel) : "";
  return { accessNotes: String(input.accessNotes || "").trim().slice(0, 600), contactChannel: channel, contactWindow: String(input.contactWindow || "").trim().slice(0, 80), tags: normalizeTags(input.tags || []) };
}

/** Texto curto que o técnico vê na OS (sem dados financeiros nem documentos). */
export function fieldCustomerNotes(customer: Record<string, unknown> | undefined) {
  if (!customer) return undefined;
  const notes = sanitizeServiceNotes(customer as CustomerServiceNotes);
  const contact = [notes.contactChannel, notes.contactWindow].filter(Boolean).join(" • ");
  if (!notes.accessNotes && !contact) return undefined;
  return { accessNotes: notes.accessNotes || "", contact };
}
