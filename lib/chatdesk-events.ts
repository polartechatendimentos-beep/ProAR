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

function evolutionDocumentName(document: Record<string, unknown>) {
  const name = typeof document.fileName === "string"
    ? document.fileName.replace(/[\p{Cc}\p{Cf}]/gu, "").split(/[\\/]/).at(-1)?.trim().slice(0, 255)
    : "";
  return name || undefined;
}

export const evolutionMessageWithoutText = "Mensagem sem texto. Consulte o anexo no WhatsApp.";

function evolutionContent(value: unknown) {
  let message = object(value);
  // Both wrappers can be nested. View-once payloads keep their existing handling.
  for (let depth = 0; depth < 5; depth++) {
    const wrapper = message.ephemeralMessage ?? message.documentWithCaptionMessage;
    if (!wrapper) break;
    message = object(object(wrapper).message);
  }
  const extendedText = object(message.extendedTextMessage);
  const image = object(message.imageMessage);
  const video = object(message.videoMessage);
  const document = object(message.documentMessage);
  const audio = object(message.audioMessage);
  const buttons = object(message.buttonsResponseMessage);
  const list = object(message.listResponseMessage);
  const template = object(message.templateButtonReplyMessage);
  const mediaFileName = evolutionDocumentName(document);
  const replyToId = [extendedText, image, video, document, audio, buttons, list, template]
    .map(part => object(part.contextInfo).stanzaId)
    .find((id): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(id));
  const text = [message.conversation, extendedText.text, image.caption, video.caption, document.caption,
    buttons.selectedDisplayText, list.title, template.selectedDisplayText]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  const mediaKind = message.imageMessage ? "foto" as const : message.audioMessage ? "áudio" as const
    : message.videoMessage ? "vídeo" as const : message.documentMessage ? "documento" as const : undefined;
  return {replyToId, mediaKind, mediaFileName, text:text?.slice(0,8000)};
}

export function groupAttachmentKey(rows:unknown, group:string, id:string) {
  if (!Array.isArray(rows)) return null;
  for (const item of rows) {
    const row = object(item), key = object(row.key);
    if (key.remoteJid !== group || key.id !== id || typeof key.fromMe !== "boolean") continue;
    const {mediaKind} = evolutionContent(row.message);
    if (!mediaKind) continue;
    return {kind:mediaKind, key:{id,remoteJid:group,fromMe:key.fromMe,
      ...(typeof key.participant === "string" ? {participant:key.participant} : {})}};
  }
  return null;
}

export function evolutionGroupHistory(rows:unknown[], groupId:string) {
  const seen = new Set<string>();
  return rows.flatMap(item => {
    const row = object(item), key = object(row.key);
    if (key.remoteJid !== groupId || typeof key.id !== "string" || !key.id || key.id.length > 512 || seen.has(key.id)) return [];
    const timestamp = Number(row.messageTimestamp);
    const at = timestamp >= 1e12 ? timestamp / 1000 : timestamp;
    if (!Number.isFinite(at) || at <= 0 || at * 1000 > Date.now() + 300000) return [];
    const {text, mediaKind, mediaFileName} = evolutionContent(row.message);
    const author = key.fromMe === true ? "Equipe" : String(row.pushName || key.participant || "Participante").slice(0,100);
    seen.add(key.id);
    return [{id:key.id, at, author, text:text ?? (mediaKind ? "" : "Anexo ou evento"), mediaKind, mediaFileName}];
  }).sort((a,b)=>b.at-a.at).slice(0,50).reverse();
}

// Only a direct conversation or its LID alias can identify a customer's thread.
function directPhone(primary: unknown, alternate: unknown) {
  const phoneOf = (jid: unknown) => typeof jid === "string"
    ? /^([1-9]\d{9,14})(?::\d{1,5})?@s\.whatsapp\.net$/.exec(jid)?.[1]
    : undefined;
  const phone = phoneOf(primary);
  const alias = phoneOf(alternate);
  if (phone) return alias && alias !== phone ? undefined : phone;
  if (primary == null || (typeof primary === "string" && /^\d+(?::\d{1,5})?@lid$/.test(primary))) return alias;
}

function parseEvolutionMessages(value: unknown, expectedInstance: string, fromMe: boolean) {
  const body = object(value);
  if (body.instance !== expectedInstance || String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPSERT") return [];
  const data = Array.isArray(body.data) ? body.data : [body.data];
  return data.slice(0, 50).flatMap(item => {
    const row = object(item), key = object(row.key);
    if (key.fromMe !== fromMe || typeof key.id !== "string" || !key.id || key.id.length > 512) return [];
    const phone = directPhone(key.remoteJid, key.remoteJidAlt);
    if (!phone) return [];
    const {replyToId, mediaKind, mediaFileName, text} = evolutionContent(row.message);
    const timestamp = Number(row.messageTimestamp);
    const millis = timestamp > 1000000000000 ? timestamp : timestamp * 1000;
    if (!Number.isFinite(millis) || millis <= 0 || millis > Date.now() + 300000 || !Number.isFinite(new Date(millis).getTime())) return [];
    return [{ id: key.id, ...(replyToId ? { replyToId } : {}), ...(mediaKind ? { mediaKind } : {}), ...(mediaFileName ? { mediaFileName } : {}), phone, name: typeof row.pushName === "string" ? row.pushName.slice(0, 100) : phone, text: text?.slice(0, 8000) ?? evolutionMessageWithoutText, at: new Date(millis).toISOString() }];
  });
}

export function parseEvolutionInbound(value: unknown, expectedInstance: string) {
  return parseEvolutionMessages(value, expectedInstance, false);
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
    const phone = directPhone(row.remoteJid ?? key.remoteJid, row.remoteJidAlt ?? key.remoteJidAlt);
    if (!phone) return [];
    const status = row.status ?? object(row.update).status;
    const deliveryStatus: DeliveryStatus | null = status === "DELIVERY_ACK" || status === 3 ? "delivered"
      : status === "READ" || status === "PLAYED" || status === 4 || status === 5 ? "read"
        : status === "ERROR" || status === 0 ? "failed" : null;
    return deliveryStatus ? [{ providerMessageId, phone, deliveryStatus }] : [];
  });
}

export function parseEvolutionOutbound(value: unknown, expectedInstance: string) {
  return parseEvolutionMessages(value, expectedInstance, true);
}
