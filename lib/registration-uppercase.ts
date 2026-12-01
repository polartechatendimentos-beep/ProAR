export const CUSTOMER_NAME_FIELDS = ["name", "legalName", "tradeName", "contact"] as const;
export const PRODUCT_TEXT_FIELDS = ["name", "description"] as const;

// Do not change the case of embedded URLs or email addresses.
const keepCase = /((?:(?:https?:\/\/|www\.|mailto:)\S+|[\w.!#$%&'*+/=?^_`{|}~-]+@[\w.-]+\.[\w-]+))/gi;

export function uppercaseRegistrationText(value: string): string {
  return value.trim().split(keepCase).map((part, index) => index % 2 ? part : part.toLocaleUpperCase("pt-BR")).join("");
}

export function normalizeRegistration<T extends object>(record: T, fields: readonly string[], previous?: T): T {
  const current = record as Record<string, unknown>;
  const prior = previous as Record<string, unknown> | undefined;
  let result = record;
  for (const field of fields) {
    const value = current[field];
    if (typeof value !== "string" || (prior && prior[field] === value)) continue;
    const normalized = uppercaseRegistrationText(value);
    if (normalized === value) continue;
    if (result === record) result = { ...record };
    (result as Record<string, unknown>)[field] = normalized;
  }
  return result;
}

export function registrationNameKey(value: unknown): string {
  return typeof value === "string" ? value.trim().normalize("NFC").toLocaleUpperCase("pt-BR") : "";
}

export function findUniqueRegistrationName<T extends { name: string }>(records: readonly T[], name: unknown): T | undefined {
  const key = registrationNameKey(name);
  if (!key) return undefined;
  const matches = records.filter(row => registrationNameKey(row.name) === key);
  return matches.length === 1 ? matches[0] : undefined;
}
