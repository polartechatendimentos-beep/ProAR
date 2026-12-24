import { normalizeWhatsAppPhone } from "./chatdesk-phone.ts";
type Contact = { phone?: string; whatsapp?: string; status?: string };
export function hasUsablePhone(value?: string): boolean {
  if (!value?.trim() || !/^[+\d\s().-]+$/.test(value)) return false;
  try { normalizeWhatsAppPhone(value); return true; } catch { return false; }
}
export function contactReviewRequired(customer: Contact): boolean {
  return customer.status === "Ativo" && !hasUsablePhone(customer.phone) && !hasUsablePhone(customer.whatsapp);
}
