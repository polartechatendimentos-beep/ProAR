import type {VerifiedWhatsAppQuote} from "./whatsapp-history-media";
import { createHash } from "node:crypto";
import { databaseFetch } from "./supabase-rest";
import { resolveTenantDb, tenantHeaders } from "./tenant-rest";
import { evolutionConnection } from "./evolution-tenant";
import { evolutionRequestWithConfig, sendEvolutionTextWithConfig } from "./proar-evolution";
import { isWhatsAppContactBlocked } from "./whatsapp-channel-optout";
import { extraEvolutionConfig } from "./evolution-extra-channel";
import {isPolartech,polartechWhatsAppNumbers} from "./proar-whatsapp-purpose";
import { verifiedWhatsAppOrigin, type WhatsAppOrigin } from "./whatsapp-account-origin";
import { resolveVerifiedSender, verifiedSenderSource } from "./evolution-verified-sender";
import {appointmentRecipientFingerprint} from "./proar-appointment-origin";
import type { EvolutionConfig } from "./proar-evolution";

export const evolutionJobPrefix = (companyId: string) => `whatsapp-send:${createHash("sha256").update(companyId).digest("hex")}:`;
export const evolutionJobId = (companyId: string, sourceId: string) => evolutionJobPrefix(companyId) + createHash("sha256").update(sourceId).digest("hex");
export async function dispatchEvolutionJob(companyId: string, sourceId: string, to: string, text: string, stillAllowed?: () => Promise<boolean>, quoted?:VerifiedWhatsAppQuote) {
  return dispatchJob(companyId,sourceId,to,text,stillAllowed,quoted);
}
/** The bridge must use this explicitly verified route, never the default sender. */
export async function dispatchVerifiedEvolutionJob(companyId:string,sourceId:string,origin:WhatsAppOrigin,to:string,text:string,stillAllowed:()=>Promise<boolean>){
  if(!origin.accountNumber)return {status:"blocked-origin"};
  return dispatchJob(companyId,verifiedSenderSource(sourceId,origin),to,text,stillAllowed,undefined,origin,sourceId.startsWith("appointment:")?sourceId:undefined);
}
async function resolveOrigin(companyId:string,origin:WhatsAppOrigin){
  return resolveVerifiedSender(companyId,origin,async(id,channel)=>channel==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,channel),verifiedWhatsAppOrigin);
}
async function dispatchJob(companyId: string, sourceId: string, to: string, text: string, stillAllowed?: () => Promise<boolean>, quoted?:VerifiedWhatsAppQuote, origin?:WhatsAppOrigin,appointmentSourceId?:string) {
  if (await isWhatsAppContactBlocked(companyId,to)) {
    const db = await resolveTenantDb(companyId);
    if (!db.url || !db.key) throw new Error("Base da empresa indisponível.");
    const at = new Date().toISOString();
    const blocked = await databaseFetch(`${db.url}/rest/v1/proar_state?on_conflict=id`, { method: "POST", headers: { ...tenantHeaders(db.key), Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ id: evolutionJobId(companyId, sourceId), payload: { companyId, status: "blocked-optout", sourceId, recipient: `••••${to.slice(-4)}`, createdAt: at }, updated_at: at }) });
    if (!blocked.ok) throw new Error("Não foi possível registrar o bloqueio de envio.");
    return { status: "blocked-optout" };
  }
  let config:EvolutionConfig|null=origin?await resolveOrigin(companyId,origin):(await evolutionConnection(companyId))?.config??null;
  if(!config&&origin)return {status:"blocked-origin"};
  if (!config) throw new Error("WhatsApp não configurado.");
  // Appointment responses may mutate a real OS. Bind the original send
  // to the verified physical account without changing the existing job ID.
  const appointment=sourceId.startsWith("appointment:")||Boolean(appointmentSourceId);
  if(appointment&&!origin){origin=await verifiedWhatsAppOrigin(config,"principal");if(!origin.accountNumber||!/^[1-9]\d{9,14}$/.test(to))return {status:"blocked-origin"};config=await resolveOrigin(companyId,origin);if(!config)return {status:"blocked-origin"};}
  // General ERP jobs may not silently use the dedicated prospecting number.
  if(isPolartech(companyId)){const sender=await verifiedWhatsAppOrigin(config,origin?.channel??"principal");if(sender.accountNumber!==polartechWhatsAppNumbers.general)return {status:"blocked-origin"};}
  const state = await evolutionRequestWithConfig(config, "instance/connectionState");
  if (state.instance?.state !== "open") return { status: "disconnected" };
  const db = await resolveTenantDb(companyId);
  if (!db.url || !db.key) throw new Error("Base da empresa indisponível.");
  const id = evolutionJobId(companyId, sourceId);
  const endpoint = `${db.url}/rest/v1/proar_state`;
  const createdAt = new Date().toISOString();
  const payload = { companyId, status: "processing", sourceId, recipient: `••••${to.replace(/\D/g, "").slice(-4)}`, createdAt,
    ...(appointment&&origin?{appointmentOrigin:origin,appointmentRecipientFingerprint:appointmentRecipientFingerprint(to),...(appointmentSourceId?{appointmentSourceId}:{})}:{}),
    fingerprint: createHash("sha256").update(JSON.stringify({ to, text, ...(quoted?{quoted:quoted.key.id}:{}) })).digest("hex") };
  const claim = await databaseFetch(`${endpoint}?on_conflict=id`, {
    method: "POST", headers: { ...tenantHeaders(db.key), Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ id, payload, updated_at: createdAt }),
  });
  if (!claim.ok) throw new Error("Não foi possível registrar o envio.");
  const claimed = await claim.json();
  if (!claimed.length) return { status: "duplicate" };
  let allowed=true;
  try{
    if(stillAllowed)allowed=await stillAllowed();
    if(origin&&allowed){
      // Recheck after the unique job claim and after the caller checks live ownership.
      config=await resolveOrigin(companyId,origin);
      allowed=Boolean(config)&&!await isWhatsAppContactBlocked(companyId,to);
    }
    if(allowed&&config&&isPolartech(companyId)){const sender=await verifiedWhatsAppOrigin(config,origin?.channel??"principal");allowed=sender.accountNumber===polartechWhatsAppNumbers.general;}
  }catch(error){if(!origin)throw error;allowed=false;}
  if (!allowed||!config) {
    const blocked = await databaseFetch(`${endpoint}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: tenantHeaders(db.key),
      body: JSON.stringify({ payload: { ...payload, status: "blocked-context" }, updated_at: new Date().toISOString() }) });
    if (!blocked.ok) throw new Error("Não foi possível registrar o bloqueio de envio.");
    return { status: "blocked-context" };
  }
  let accepted: { messageId: string };
  try {
    accepted = await sendEvolutionTextWithConfig(config, to, text,quoted);
  } catch {
    // A timeout can occur after provider acceptance. No blind retry is allowed.
    const uncertain = await databaseFetch(`${endpoint}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: tenantHeaders(db.key),
      body: JSON.stringify({ payload: { ...payload, status: "unknown", error: "Envio sem confirmação. Confira o WhatsApp antes de reenviar." }, updated_at: new Date().toISOString() }) });
    if (!uncertain.ok) throw new Error("Envio sem confirmação; registro pendente de conferência.");
    return { status: "unknown" };
  }
  const saved = await databaseFetch(`${endpoint}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: tenantHeaders(db.key),
    body: JSON.stringify({ payload: { ...payload, status: "accepted", providerMessageId: accepted.messageId }, updated_at: new Date().toISOString() }) });
  if (!saved.ok) throw new Error("Mensagem aceita pelo servidor, mas o histórico precisa de conferência.");
  return { status: "accepted", messageId: accepted.messageId };
}

export async function evolutionSendHistory(companyId: string) {
  const db = await resolveTenantDb(companyId);
  if (!db.url || !db.key) throw new Error("Base da empresa indisponível.");
  const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=like.${evolutionJobPrefix(companyId)}*&order=updated_at.desc&limit=30`, { headers: tenantHeaders(db.key), cache: "no-store" });
  if (!response.ok) throw new Error("Histórico de envio indisponível.");
  const rows = await response.json() as { payload: Record<string, unknown> }[];
  return rows.filter(row => row.payload?.companyId === companyId).map(({ payload }) => ({ status: payload.status, recipient: payload.recipient, createdAt: payload.createdAt, error: payload.error }));
}

/** Atomic alias claim: the previous scheduler's unscoped source must remain
 * blocked even if the verified-account pilot is disabled later. This record
 * is a suppression marker, never provider acceptance or delivery. */
export async function reserveLegacyEvolutionSource(companyId:string,legacySourceId:string,verifiedSourceId:string,to:string){
 if(!companyId||!legacySourceId||!verifiedSourceId||! /^55\d{10,11}$/.test(to))return false;
 const db=await resolveTenantDb(companyId);if(!db.url||!db.key)return false;
 const id=evolutionJobId(companyId,legacySourceId),at=new Date().toISOString();
 const response=await databaseFetch(db.url+"/rest/v1/proar_state?on_conflict=id",{method:"POST",headers:{...tenantHeaders(db.key),Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({id,payload:{companyId,sourceId:legacySourceId,verifiedSourceId,status:"reserved-verified",recipient:"••••"+to.slice(-4),createdAt:at},updated_at:at})});
 if(!response.ok)return false;const rows=await response.json();return Array.isArray(rows)&&rows.length===1&&rows[0]?.id===id;
}
