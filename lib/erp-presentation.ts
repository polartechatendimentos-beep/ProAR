import { normalizeBrazilDocument } from "./document-validation.ts";
import { formatBrazilDate } from "./date-format.ts";

/** Masks are for display only. Canonical identification remains the existing record ID. */
export function formatCnpjInput(raw: unknown): string {
  const digits = normalizeBrazilDocument(raw).slice(0, 14);
  const groups = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 8), digits.slice(8, 12), digits.slice(12, 14)];
  return groups[0] + (groups[1] ? "." + groups[1] : "") + (groups[2] ? "." + groups[2] : "") + (groups[3] ? "/" + groups[3] : "") + (groups[4] ? "-" + groups[4] : "");
}

export function formatCpfCnpjInput(raw: unknown): string {
  const doc = normalizeBrazilDocument(raw).slice(0,14);
  if (/[A-Z]/.test(doc) || doc.length > 11) return formatCnpjInput(doc);
  return [doc.slice(0,3),doc.slice(3,6),doc.slice(6,9)].filter(Boolean).join(".") + (doc.length>9?"-"+doc.slice(9):"");
}

/** Do not reinterpret international or incomplete telephone numbers as Brazilian. */
export function formatBrazilPhone(raw: unknown): string {
  const text = String(raw ?? "").trim(), digits = text.replace(/\D/g, "");
  const international = /^\+?55/.test(text) && (digits.length === 12 || digits.length === 13);
  const national = international ? digits.slice(2) : digits;
  if (!/^\+?[\d ()-]+$/.test(text) || (text.startsWith("+") && !international) || !/^\d{10,11}$/.test(national)) return text;
  return (international ? "+55 " : "") + "(" + national.slice(0, 2) + ") " + national.slice(2, -4) + "-" + national.slice(-4);
}

const uuidPattern = /(?:\b[A-Za-z][A-Za-z0-9_.-]*[-:])?\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
type Named = {id?: string; name?: string; client?: string};

/** Redact internal technical identifiers even when embedded in a description or change value.
 * Resolve the exact UUID only from records already visible to the authorized session. */
export function auditDisplayText(raw: unknown, references: ReadonlyMap<string,string>): string {
  return String(raw ?? "").replace(uuidPattern, match => references.get(match.toLocaleLowerCase("pt-BR")) || "Registro vinculado");
}
export function auditReferenceMap(customers: readonly Named[] = [], orders: readonly Named[] = []): Map<string,string> {
  const result = new Map<string,string>();
  for (const row of customers) if (row.id && row.name) result.set(row.id.toLocaleLowerCase("pt-BR"), row.name);
  for (const row of orders) if (row.id && row.client) result.set(row.id.toLocaleLowerCase("pt-BR"), row.client);
  return result;
}
export function auditRecordLabel(raw: unknown, references: ReadonlyMap<string,string>): string {
  return auditDisplayText(raw, references);
}
export function auditFieldValue(raw: unknown, field: string, references: ReadonlyMap<string,string>): string {
  if (typeof raw !== "string") return auditDisplayText(raw, references);
  if (/^(?:date|dueDate|vencimento|data)$/i.test(field)) return formatBrazilDate(raw, auditDisplayText(raw,references));
  if (/^(?:phone|whatsapp|telefone|celular)$/i.test(field)) return formatBrazilPhone(raw);
  if (/^(?:cnpj|doc|cpf\/cnpj)$/i.test(field) && /^[A-Z0-9]{12}\d{2}$/.test(normalizeBrazilDocument(raw))) return formatCnpjInput(raw);
  return auditDisplayText(raw,references);
}
