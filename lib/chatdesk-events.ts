import { createHmac, timingSafeEqual } from "node:crypto";
import type { DeliveryStatus } from "./chatdesk-delivery";
export function chatWebhookToken(companyId: string, secret: string) {
  if (!companyId || secret.length < 32) throw new Error("Recebimento seguro indisponível.");
  return createHmac("sha256", secret).update(`proar-chatdesk-webhook:v1:${companyId}`).digest("hex");
}
export function validChatWebhookToken(companyId: string, secret: string, provided: string) {
  const expected = Buffer.from(chatWebhookToken(companyId, secret));
  const actual = Buffer.from(provided);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const phoneJid = /^[1-9]\d{9,14}@s\.whatsapp\.net$/;
// WhatsApp now addresses many chats by a private id ("...@lid"). Evolution
// sends the phone address beside it, under a name that depends on its
// version (remoteJidAlt, senderPn, participantAlt). Read every known spot
// before the raw remoteJid, so LID chats are not dropped in silence.
function evolutionPhoneJid(row: Record<string, unknown>, key: Record<string, unknown>) {
  return [key.remoteJidAlt, row.remoteJidAlt, key.senderPn, row.senderPn, key.participantAlt, key.participantPn, key.remoteJid, row.remoteJid]
    .find((value): value is string => typeof value === "string" && phoneJid.test(value));
}
// Counts why MESSAGES_UPSERT records were skipped, so the webhook log shows
// a LID chat without a phone address instead of a bare "no events".
export function evolutionInboundSkips(value: unknown) {
  const body = object(value), counts: Record<string, number> = {};
  if (String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPSERT") return counts;
  const data = Array.isArray(body.data) ? body.data : [body.data];
  for (const item of data.slice(0, 50)) {
    const row = object(item), key = object(row.key), remote = String(key.remoteJid ?? row.remoteJid ?? "");
    const reason = evolutionPhoneJid(row, key) ? null : remote.endsWith("@lid") ? "lid_without_phone"
      : remote.endsWith("@g.us") ? "group" : remote.endsWith("@broadcast") ? "broadcast" : remote.endsWith("@newsletter") ? "newsletter" : "unknown_address";
    if (reason) counts[reason] = (counts[reason] ?? 0) + 1;
  }
  return counts;
}
export function parseEvolutionInbound(value: unknown, expectedInstance: string) {
  const body = object(value);
  if (body.instance !== expectedInstance || String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPSERT") return [];
  const data = Array.isArray(body.data) ? body.data : [body.data];
  return data.slice(0, 50).flatMap(item => {
    const row = object(item), key = object(row.key);
    if (key.fromMe !== false || typeof key.id !== "string" || !key.id || key.id.length > 512) return [];
    const jid = evolutionPhoneJid(row, key);
    if (typeof jid !== "string") return [];
    let message = object(row.message);
    if (message.ephemeralMessage) message = object(object(message.ephemeralMessage).message);
    const extendedText = object(message.extendedTextMessage);
    const reference = object(extendedText.contextInfo).stanzaId;
    const replyToId = typeof reference === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(reference) ? reference : undefined;
    const text = message.conversation || extendedText.text || object(message.imageMessage).caption || object(message.buttonsResponseMessage).selectedDisplayText;
    const mediaKind = message.imageMessage ? "foto" as const : message.audioMessage ? "áudio" as const
      : message.videoMessage ? "vídeo" as const : message.documentMessage ? "documento" as const : undefined;
    const timestamp = Number(row.messageTimestamp);
    const millis = timestamp > 1000000000000 ? timestamp : timestamp * 1000;
    if (!Number.isFinite(millis) || millis <= 0 || millis > Date.now() + 300000 || !Number.isFinite(new Date(millis).getTime())) return [];
    return [{ id: key.id, ...(replyToId ? { replyToId } : {}), ...(mediaKind ? { mediaKind } : {}), phone: jid.split("@")[0], name: typeof row.pushName === "string" ? row.pushName.slice(0, 100) : jid.split("@")[0], text: typeof text === "string" && text.trim() ? text.slice(0, 8000) : "Mensagem sem texto. Consulte o anexo no WhatsApp.", at: new Date(millis).toISOString() }];
  });
}

// Separate the tenant's first-response setting from its background reminder
// setting. The platform kill switch remains in force for both paths.
export function canReplyToNewInbound(
  input: { activatedAt: string; testPhone?: string; eventAt: string; phone: string; text: string; acceptNewTurns?: boolean },
  now = Date.now(),
): boolean {
  const since = Date.parse(input.activatedAt), at = Date.parse(input.eventAt);
  if (!Number.isFinite(since) || !Number.isFinite(at) || at <= since || at > now || now - at > 300_000) return false;
  if (input.testPhone && input.phone !== input.testPhone) return false;
  const text = input.text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (input.acceptNewTurns) return Boolean(text);
  if (!text || text === "mensagem sem texto. consulte o anexo no whatsapp.") return false;
  return !/^(?:ok|certo|entendi|beleza|(?:muito )?obrigad[oa]|valeu)[.!\s]*$/.test(text);
}

// Evolution's baileys provider emits a flat MESSAGES_UPDATE record. Accept
// the nested event variant as well, but never infer delivery from SERVER_ACK.
export function parseEvolutionDelivery(value: unknown, expectedInstance: string) {
  const body = object(value);
  if (body.instance !== expectedInstance || String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPDATE") return [];
  const data = Array.isArray(body.data) ? body.data : [body.data];
  return data.slice(0, 50).flatMap(item => {
    const row = object(item), key = object(row.key), providerMessageId = row.keyId || key.id;
    if ((row.fromMe ?? key.fromMe) !== true || typeof providerMessageId !== "string" || !providerMessageId || providerMessageId.length > 512) return [];
    const jid = evolutionPhoneJid(row, key);
    if (typeof jid !== "string") return [];
    const status = row.status ?? object(row.update).status;
    const deliveryStatus: DeliveryStatus | null = status === "DELIVERY_ACK" || status === 3 ? "delivered"
      : status === "READ" || status === "PLAYED" || status === 4 || status === 5 ? "read"
        : status === "ERROR" || status === 0 ? "failed" : null;
    return deliveryStatus ? [{ providerMessageId, phone: jid.split("@")[0], deliveryStatus }] : [];
  });
}

export function parseEvolutionOutbound(value: unknown, expectedInstance: string) {
  const body = object(value);
  if (body.instance !== expectedInstance || String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPSERT") return [];
  const data = Array.isArray(body.data) ? body.data : [body.data];
  return data.slice(0, 50).flatMap(item => {
    const row = object(item), key = object(row.key);
    if (key.fromMe !== true || typeof key.id !== "string" || !key.id || key.id.length > 512) return [];
    const jid = evolutionPhoneJid(row, key);
    if (typeof jid !== "string") return [];
    let message = object(row.message);
    if (message.ephemeralMessage) message = object(object(message.ephemeralMessage).message);
    const extendedText = object(message.extendedTextMessage);
    const reference = object(extendedText.contextInfo).stanzaId;
    const replyToId = typeof reference === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(reference) ? reference : undefined;
    const text = message.conversation || extendedText.text || object(message.imageMessage).caption || object(message.buttonsResponseMessage).selectedDisplayText;
    const mediaKind = message.imageMessage ? "foto" as const : message.audioMessage ? "áudio" as const
      : message.videoMessage ? "vídeo" as const : message.documentMessage ? "documento" as const : undefined;
    const timestamp = Number(row.messageTimestamp);
    const millis = timestamp > 1000000000000 ? timestamp : timestamp * 1000;
    if (!Number.isFinite(millis) || millis <= 0 || millis > Date.now() + 300000 || !Number.isFinite(new Date(millis).getTime())) return [];
    return [{ id: key.id, phone: jid.split("@")[0], text: typeof text === "string" && text.trim() ? text.slice(0,8000) : "Mensagem sem texto. Consulte o anexo no WhatsApp.", at: new Date(millis).toISOString(), ...(replyToId ? {replyToId}:{}), ...(mediaKind ? {mediaKind}:{}) }];
  });
}
