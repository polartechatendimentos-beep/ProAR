import { formatBrazilDate } from "./date-format.ts";

/** Masks are for display only. Canonical identification remains the existing record ID. */
export function formatCnpjInput(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "").slice(0, 14);
  const groups = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 8), digits.slice(8, 12), digits.slice(12, 14)];
  return groups[0] + (groups[1] ? "." + groups[1] : "") + (groups[2] ? "." + groups[2] : "") + (groups[3] ? "/" + groups[3] : "") + (groups[4] ? "-" + groups[4] : "");
}

/** Do not reinterpret international or incomplete telephone numbers as Brazilian. */
export function formatBrazilPhone(raw: unknown): string {
  const text = String(raw ?? "").trim(), digits = text.replace(/\D/g, "");
  const international = /^\+?55/.test(text) && (digits.length === 12 || digits.length === 13);
  const national = international ? digits.slice(2) : digits;
  if (!/^\+?[\d ()-]+$/.test(text) || (text.startsWith("+") && !international) || !/^\d{10,11}$/.test(national)) return text;
  return (international ? "+55 " : "") + "(" + national.slice(0, 2) + ") " + national.slice(2, -4) + "-" + national.slice(-4);
}

/** Presentation only: mask complete numeric CPF/CNPJ; preserve incomplete, foreign or alphanumeric IDs. */
export function formatBrazilDocument(raw: unknown): string {
  const text=String(raw??"").trim();
  if (!/^[\d .\/-]+$/.test(text)) return text;
  const digits=text.replace(/\D/g,"");
  if (digits.length===11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (digits.length===14) return formatCnpjInput(digits);
  return text;
}

/** Keep the quantity as supplied; zero is not an absent value. */
export function formatErpQuantity(raw: unknown): string {
  return typeof raw==="number"&&Number.isFinite(raw)
    ? raw.toLocaleString("pt-BR",{maximumFractionDigits:12})
    : raw===undefined||raw===null||raw===""||typeof raw==="number"?"—":String(raw);
}

/** Preserve a legacy Brazilian date instead of interpreting it as an American date. */
export function formatErpDate(raw: unknown): string {
  const text=String(raw??"").trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) {
    const iso=text.split("/").reverse().join("-");
    return formatBrazilDate(iso,"—");
  }
  if (/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(text)) return formatBrazilDate(text,"—");
  return text||"—";
}

/** Date comparison key uses the same calendar day shown to the operator. */
export function erpDateKey(raw: unknown): string {
  const date=formatErpDate(raw);
  return /^\d{2}\/\d{2}\/\d{4}$/.test(date)?date.split("/").reverse().join("-"):"";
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
  if (/^(?:cnpj|cpf|doc|cpf\/cnpj)$/i.test(field)) return auditDisplayText(formatBrazilDocument(raw),references);
  return auditDisplayText(raw,references);
}
