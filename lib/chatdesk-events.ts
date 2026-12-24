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
// The remote JID identifies the conversation. A participant or sender may
// instead identify the company's own account or another chat participant.
// Never let those fields override a valid remote phone or convert a group,
// status or broadcast into a private conversation.
function hasNonPrivateConversationEvidence(row:Record<string,unknown>,key:Record<string,unknown>){
 const envelope=[key.remoteJid,row.remoteJid,key.remoteJidAlt,row.remoteJidAlt,key.groupJid,row.groupJid];
 return key.isGroup===true||row.isGroup===true||envelope.some(value=>typeof value==="string"&&/@(?:g\.us|broadcast|newsletter)$/i.test(value));
}
function evolutionPhoneJid(row: Record<string, unknown>, key: Record<string, unknown>, inbound: boolean) {
  const remote = key.remoteJid ?? row.remoteJid;
  // Some provider variants normalize the top-level address to a participant.
  // A group, broadcast or newsletter indicator anywhere in the conversation
  // envelope must win over a private-phone fallback.
  if(hasNonPrivateConversationEvidence(row,key))return undefined;
  if (typeof remote !== "string") return undefined;
  if (phoneJid.test(remote)) {
    const alternate = [key.remoteJidAlt, row.remoteJidAlt, row.remoteJid].filter(value => typeof value === "string" && phoneJid.test(value));
    // A reply with conflicting explicit conversation addresses must never
    // be attributed to either customer without verified mapping.
    return alternate.some(value => value !== remote) ? undefined : remote;
  }
  if (!/^\d+@lid$/.test(remote)) return undefined;
  const alternates = [...new Set([key.remoteJidAlt, row.remoteJidAlt].filter((value): value is string => typeof value === "string" && phoneJid.test(value)))];
  if (alternates.length) return alternates.length === 1 ? alternates[0] : undefined;
  // Older provider versions supply senderPn for incoming private LID
  // messages. For outgoing messages/receipts it could be our own number.
  if (!inbound || key.participant || row.participant || key.participantAlt || key.participantPn) return undefined;
  const candidates = [...new Set([key.senderPn, row.senderPn].filter((value): value is string => typeof value === "string" && phoneJid.test(value)))];
  return candidates.length === 1 ? candidates[0] : undefined;
}
// Companion devices may wrap a sent message; documents can wrap captions.
 // Never unwrap view-once content or provider URLs.
function messageContent(row:Record<string,unknown>){
 let message=object(row.message);
 for(let depth=0;depth<4;depth++){
  const wrapper=message.deviceSentMessage??message.documentWithCaptionMessage??message.ephemeralMessage;
  if(!wrapper)break;
  message=object(object(wrapper).message);
 }
 return message;
}
function isControlMessage(message:Record<string,unknown>){return Boolean(message.reactionMessage||message.protocolMessage||message.editedMessage);}
export function parseEvolutionReactions(value:unknown,expectedInstance:string){
 const body=object(value);if(body.instance!==expectedInstance||!["MESSAGES_UPSERT","SEND_MESSAGE"].includes(String(body.event).toUpperCase().replace(/\./g,"_")))return [];
 const data=Array.isArray(body.data)?body.data:[body.data];
 return data.slice(0,50).flatMap(item=>{
  const row=object(item),key=object(row.key),reaction=object(messageContent(row).reactionMessage),target=object(reaction.key);
  const remote=evolutionPhoneJid(row,key,key.fromMe===false),text=reaction.text,ts=Number(row.messageTimestamp),ms=ts>1000000000000?ts:ts*1000;
  if(!remote||target.remoteJid!==remote||typeof target.id!=="string"||!target.id||target.id.length>512||typeof target.fromMe!=="boolean"||typeof key.fromMe!=="boolean"||typeof key.id!=="string"||!key.id||typeof text!=="string"||text.length>32||text!==""&&!/\p{Extended_Pictographic}/u.test(text)||!Number.isFinite(ms)||ms<=0||ms>Date.now()+300000)return [];
  return [{phone:remote.split("@")[0],id:key.id,targetId:target.id,targetDirection:target.fromMe?"out" as const:"in" as const,fromMe:key.fromMe,reaction:text,at:new Date(ms).toISOString()}];
 });
}
function contentDetails(message:Record<string,unknown>){
 const kind=message.imageMessage||message.stickerMessage?"foto" as const:message.audioMessage?"áudio" as const:message.videoMessage||message.ptvMessage?"vídeo" as const:message.documentMessage?"documento" as const:undefined;
 const location=object(message.locationMessage||message.liveLocationMessage),contact=object(message.contactMessage),contacts=object(message.contactsArrayMessage);
 const lat=location.degreesLatitude,lon=location.degreesLongitude;
 const locationText=typeof lat==="number"&&Number.isFinite(lat)&&Math.abs(lat)<=90&&typeof lon==="number"&&Number.isFinite(lon)&&Math.abs(lon)<=180?`Localização compartilhada: ${lat.toFixed(6)}, ${lon.toFixed(6)}`:undefined;
 const vcard=typeof contact.vcard==="string"?contact.vcard.slice(0,8000):"";
 const phone=/^TEL(?:;[^:\r\n]*)?:\s*(\+?[0-9() .-]{10,30})\s*$/mi.exec(vcard)?.[1]?.trim();
 const contactText=typeof contact.displayName==="string"?"Contato compartilhado: "+contact.displayName.slice(0,120)+(phone?" · "+phone:""):Array.isArray(contacts.contacts)?`Contatos compartilhados (${contacts.contacts.length})`:undefined;
 const text=locationText||contactText||message.conversation||object(message.extendedTextMessage).text||object(message.imageMessage).caption||object(message.videoMessage).caption||object(message.documentMessage).caption||object(message.buttonsResponseMessage).selectedDisplayText;
 const filename=object(message.documentMessage).fileName;
 return {mediaKind:kind,text,mediaFileName:typeof filename==="string"?filename.slice(0,180):undefined};
}
export type UnresolvedEvolutionMessage = {reason?:"account_mismatch";accountNumber?:string;id:string;direction:"in"|"out";remote:string;alternate?:string;at:string;text:string;mediaKind?:"foto"|"áudio"|"vídeo"|"documento"};
/** Preserve unresolved private messages separately, never under a guessed phone.
 * Do not copy the raw provider body, credentials, URLs or attachment bytes. */
export function unresolvedEvolutionMessages(value:unknown,expectedInstance:string):UnresolvedEvolutionMessage[]{
 const body=object(value);
 if(body.instance!==expectedInstance||String(body.event).toUpperCase().replace(/\./g,"_")!=="MESSAGES_UPSERT")return [];
 const data=Array.isArray(body.data)?body.data:[body.data];
 return data.slice(0,50).flatMap(item=>{
  const row=object(item),key=object(row.key),remote=key.remoteJid??row.remoteJid;
  if(hasNonPrivateConversationEvidence(row,key)||typeof remote!=="string"||(!phoneJid.test(remote)&&!/^\d+@lid$/.test(remote))||(key.fromMe!==true&&key.fromMe!==false)||typeof key.id!=="string"||!key.id||key.id.length>512||evolutionPhoneJid(row,key,key.fromMe===false))return [];
  const timestamp=Number(row.messageTimestamp),ms=timestamp>1000000000000?timestamp:timestamp*1000;
  if(!Number.isFinite(ms)||ms<=0||ms>Date.now()+300000)return [];
  const msg=messageContent(row);
  if(isControlMessage(msg))return [];
  const {text,mediaKind}=contentDetails(msg);
  const alternate=[key.remoteJidAlt,row.remoteJidAlt].find((v):v is string=>typeof v==="string"&&phoneJid.test(v));
  return [{id:key.id,direction:key.fromMe?"out" as const:"in" as const,remote,alternate,at:new Date(ms).toISOString(),text:typeof text==="string"&&text.trim()?text.slice(0,8000):"Mensagem sem texto. Consulte o anexo no WhatsApp.",mediaKind}];
 });
}
// Counts why MESSAGES_UPSERT records were skipped, so the webhook log shows
// a LID chat without a phone address instead of a bare "no events".
export function evolutionInboundSkips(value: unknown) {
  const body = object(value), counts: Record<string, number> = {};
  if (String(body.event).toUpperCase().replace(/\./g, "_") !== "MESSAGES_UPSERT") return counts;
  const data = Array.isArray(body.data) ? body.data : [body.data];
  for (const item of data.slice(0, 50)) {
    const row = object(item), key = object(row.key), remote = String(key.remoteJid ?? row.remoteJid ?? "");
    const reason = evolutionPhoneJid(row, key, key.fromMe === false) ? null : remote.endsWith("@lid") ? "lid_without_phone"
      : remote.endsWith("@g.us") ? "group" : remote.endsWith("@broadcast") ? "broadcast" : remote.endsWith("@newsletter") ? "newsletter" : phoneJid.test(remote) ? "conflicting_remote_address" : "unknown_address";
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
    const jid = evolutionPhoneJid(row, key, key.fromMe === false);
    if (typeof jid !== "string") return [];
    const message = messageContent(row);
    if(isControlMessage(message))return [];
    const extendedText = object(message.extendedTextMessage);
    const reference = object(extendedText.contextInfo).stanzaId;
    const replyToId = typeof reference === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(reference) ? reference : undefined;
    const {text,mediaKind,mediaFileName}=contentDetails(message);
    const timestamp = Number(row.messageTimestamp);
    const millis = timestamp > 1000000000000 ? timestamp : timestamp * 1000;
    if (!Number.isFinite(millis) || millis <= 0 || millis > Date.now() + 300000 || !Number.isFinite(new Date(millis).getTime())) return [];
    return [{ id: key.id, ...(replyToId ? { replyToId } : {}), ...(mediaKind ? { mediaKind } : {}), ...(mediaFileName?{mediaFileName}:{}), phone: jid.split("@")[0], name: typeof row.pushName === "string" ? row.pushName.slice(0, 100) : jid.split("@")[0], text: typeof text === "string" && text.trim() ? text.slice(0, 8000) : "Mensagem sem texto. Consulte o anexo no WhatsApp.", at: new Date(millis).toISOString() }];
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
    const jid = evolutionPhoneJid(row, key, false);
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
  if (body.instance !== expectedInstance || !["MESSAGES_UPSERT","SEND_MESSAGE"].includes(String(body.event).toUpperCase().replace(/\./g, "_"))) return [];
  const data = Array.isArray(body.data) ? body.data : [body.data];
  return data.slice(0, 50).flatMap(item => {
    const row = object(item), key = object(row.key);
    if (key.fromMe !== true || typeof key.id !== "string" || !key.id || key.id.length > 512) return [];
    const jid = evolutionPhoneJid(row, key, false);
    if (typeof jid !== "string") return [];
    const message = messageContent(row);
    if(isControlMessage(message))return [];
    const extendedText = object(message.extendedTextMessage);
    const reference = object(extendedText.contextInfo).stanzaId;
    const replyToId = typeof reference === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(reference) ? reference : undefined;
    const {text,mediaKind,mediaFileName}=contentDetails(message);
    const timestamp = Number(row.messageTimestamp);
    const millis = timestamp > 1000000000000 ? timestamp : timestamp * 1000;
    if (!Number.isFinite(millis) || millis <= 0 || millis > Date.now() + 300000 || !Number.isFinite(new Date(millis).getTime())) return [];
    return [{ id: key.id, phone: jid.split("@")[0], text: typeof text === "string" && text.trim() ? text.slice(0,8000) : "Mensagem sem texto. Consulte o anexo no WhatsApp.", at: new Date(millis).toISOString(), ...(replyToId ? {replyToId}:{}), ...(mediaKind ? {mediaKind}:{}),...(mediaFileName?{mediaFileName}:{}) }];
  });
}
