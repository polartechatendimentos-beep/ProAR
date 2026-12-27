import {cancelObsoleteQuoteReview} from "./proar-crm-review-task";
import {validateAutonomousConfig} from "./proar-autonomous-config";
import {mergeKnowledgeReview} from "./proar-knowledge-governance";
import { validateServiceLevel } from "./chatdesk-service-level";
import { channelChatPrefix, type AdditionalWhatsAppChannel } from "./whatsapp-channel-identity";
import { validateChatCompanyProfile } from "./chatdesk-company-profile";
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { sessionFromRequest, hasPermission } from "./permissions";
import { assertActiveWhatsAppCompany } from "./evolution-tenant";
import { resolveTenantDb, tenantHeaders } from "./tenant-rest";
import { databaseFetch, supabaseRest } from "./supabase-rest";
import { commitJsonState } from "./state-commit";
import { chatSectors, canReadChat, chatQueueSummary, defaultChatQuickReplies, validateChatQuickReplies, validateBusinessHours, validateChatAutomationFlows, type ChatQuickReply, type ChatActor, type ChatConversation, type ChatSector, type LocalChatSettings } from "./chatdesk-local";

export function chatAccess(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session?.companyId) return null;
  const expected = request.headers.get("x-proar-company-id");
  if (expected && expected !== session.companyId) return null;
  const admin = session.role === "Administrador" || session.permissions.includes("*");
  const sectors: ChatSector[] = [], writeSectors: ChatSector[] = [];
  if (admin) { sectors.push(...chatSectors); writeSectors.push(...chatSectors); }
  else {
    if (hasPermission(session, "clientes.visualizar")) sectors.push("Geral", "Comercial");
    if (hasPermission(session, "os.visualizar")) sectors.push("Técnico", "PMOC");
    if (hasPermission(session, "financeiro.visualizar")) sectors.push("Financeiro");
    if (hasPermission(session, "clientes.editar")) writeSectors.push("Geral");
    if (hasPermission(session, "comercial.editar")) writeSectors.push("Comercial");
    if (hasPermission(session, "os.editar")) writeSectors.push("Técnico", "PMOC");
    if (hasPermission(session, "financeiro.editar")) writeSectors.push("Financeiro");
  }
  if (!sectors.length) return null;
  const actor: ChatActor = { username: session.username, displayName: session.displayName, role: session.role, sectors, writeSectors, canWrite: writeSectors.length > 0, admin };
  return { companyId: session.companyId, actor, session };
}
export const chatPrefix = (companyId: string) => `chatdesk:${createHash("sha256").update(companyId).digest("hex")}:`;
export const chatRecordId = (companyId: string, phone: string, channel?: AdditionalWhatsAppChannel) => {
  if (!/^[1-9]\d{9,14}$/.test(phone)) throw new Error("Telefone inválido.");
  return (channel?channelChatPrefix(companyId,channel):chatPrefix(companyId)) + phone;
};
export async function chatDb(companyId: string) {
  const db = await resolveTenantDb(companyId);
  if (!db.url || !db.key) throw new Error("Base da empresa indisponível.");
  return db;
}
export async function readChat(companyId: string, phone: string, channel?: AdditionalWhatsAppChannel) {
  const db = await chatDb(companyId);
  const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(chatRecordId(companyId, phone, channel))}&limit=1`, { headers: tenantHeaders(db.key), cache: "no-store" });
  if (!response.ok) throw new Error("Não foi possível consultar o atendimento.");
  const rows = await response.json() as { payload: ChatConversation }[];
  const chat = rows[0]?.payload;
  if (chat && (chat.companyId !== companyId || chat.phone !== phone || chat.channelId !== channel)) throw new Error("Registro de outra empresa recusado.");
  return chat || null;
}
export async function changeChat(companyId: string, phone: string, transform: (chat: ChatConversation | null) => ChatConversation | null, channel?: AdditionalWhatsAppChannel) {
  const db = await chatDb(companyId);
  for (let attempt = 0; attempt < 4; attempt++) {
    const previous = await readChat(companyId, phone, channel);
    const proposed = transform(previous);
    if (!proposed) return { chat: previous, changed: false };
    const next = cancelObsoleteQuoteReview(proposed);
    if (next.companyId !== companyId || next.phone !== phone || next.channelId !== channel) throw new Error("Atendimento inválido.");
    next.revision = (previous?.revision || 0) + 1;
    const result = await commitJsonState(databaseFetch, db.url, tenantHeaders(db.key), chatRecordId(companyId, phone, channel), previous as unknown as Record<string, unknown> | null, next as unknown as Record<string, unknown>);
    if (result.ok) return { chat: next, changed: true };
    if (!result.conflict) throw new Error("Não foi possível salvar o atendimento.");
  }
  throw new Error("Outro colaborador atualizou este atendimento. Atualize e tente novamente.");
}
export async function listFullVisibleChats(companyId: string, actor: ChatActor, offset: number, pageSize = 100, channel?: AdditionalWhatsAppChannel) {
  const db = await chatDb(companyId);
  const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=like.${channel?channelChatPrefix(companyId,channel):chatPrefix(companyId)}*&order=updated_at.desc&limit=${pageSize+1}&offset=${offset}`, { headers: tenantHeaders(db.key), cache: "no-store" });
  if (!response.ok) throw new Error("Fila indisponível.");
  const rows = await response.json() as { payload: ChatConversation }[];
  return { items: rows.slice(0, pageSize).map(row => row.payload).filter(chat => chat.companyId === companyId && chat.channelId === channel && canReadChat(actor, chat)).filter(chat => /^[1-9]\d{9,14}$/.test(chat.phone)), hasMore: rows.length > pageSize, nextOffset: offset + Math.min(rows.length, pageSize) };
}
export async function listChats(companyId: string, actor: ChatActor, offset: number, pageSize = 100) {
  const page = await listFullVisibleChats(companyId, actor, offset, pageSize);
  return { ...page, items: page.items.map(chatQueueSummary) };
}
const settingsId = (companyId: string) => `chatdesk-settings:${createHash("sha256").update(companyId).digest("hex")}`;
export async function chatSettings(companyId: string): Promise<LocalChatSettings> {
  const db = await chatDb(companyId);
  const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${settingsId(companyId)}&limit=1`, { headers: tenantHeaders(db.key), cache: "no-store" });
  if (!response.ok) throw new Error("Configuração do assistente indisponível.");
  const rows = await response.json();
  const stored = rows[0]?.payload;
  if (stored && stored.companyId !== companyId) throw new Error("Configuração inválida.");
  if (stored) return {...stored,autonomous:validateAutonomousConfig(stored.autonomous),profile:validateChatCompanyProfile(stored.profile),quickReplies:stored.quickReplies || defaultChatQuickReplies,flows:validateChatAutomationFlows(stored.flows)};
  const companyResponse = await supabaseRest(`proar_companies?select=id,trade_name,legal_name&id=eq.${encodeURIComponent(companyId)}&limit=1`);
  if (!companyResponse.ok) throw new Error("Não foi possível carregar a identificação da empresa.");
  const companies = await companyResponse.json();
  if (companies[0]?.id !== companyId) throw new Error("Empresa não identificada.");
  return { companyId, revision: 0, botEnabled: false, companyName: String(companies[0].trade_name || companies[0].legal_name || "").slice(0, 100), greeting: "", quickReplies: defaultChatQuickReplies, flows: [] };
}
export async function saveChatSettings(companyId: string, input: { revision: number; botEnabled: boolean; botTestPhone?: unknown; companyName: string; greeting: string; quickReplies?: ChatQuickReply[]; flows?: unknown; businessHours?: unknown; followUp?: unknown; profile?: unknown; serviceLevel?: unknown; autonomous?:unknown },reviewer?:string) {
  await assertActiveWhatsAppCompany(companyId);
  const db = await chatDb(companyId);
  const previous = await chatSettings(companyId);
  if (input.revision !== previous.revision) throw new Error("Configuração alterada por outro administrador. Atualize a página.");
  const botEnabled = input.botEnabled === true;
  const rawPhone = input.botTestPhone === undefined ? previous.botTestPhone || "" : input.botTestPhone;
  if (typeof rawPhone !== "string" || rawPhone.length > 40 || /[^+0-9 ()-]/.test(rawPhone)) throw new Error("Informe um número de teste válido.");
  let botTestPhone = rawPhone.replace(/\D/g, "");
  if (/^\d{10,11}$/.test(botTestPhone)) botTestPhone = `55${botTestPhone}`;
  if (botTestPhone && !/^[1-9]\d{9,14}$/.test(botTestPhone)) throw new Error("Informe o número de teste com DDD ou código do país.");
  const eventMode = !previous.botEnabled || Boolean(previous.botActivatedAt) || Boolean(botTestPhone);
  const botActivatedAt = botEnabled && eventMode
    ? (previous.botEnabled && previous.botTestPhone === botTestPhone && previous.botActivatedAt || new Date().toISOString())
    : "";
  const businessHours = input.businessHours===undefined ? previous.businessHours || [] : validateBusinessHours(input.businessHours);
  const requestedFollowup = input.followUp===undefined ? previous.followUp : input.followUp;
  const opt = requestedFollowup && typeof requestedFollowup==="object" ? requestedFollowup as {enabled?:unknown;delayMinutes?:unknown} : {};
  const delayMinutes = Number(opt.delayMinutes ?? 120);
  if (!Number.isInteger(delayMinutes)||delayMinutes<15||delayMinutes>1380) throw new Error("O lembrete deve ser entre 15 e 1380 minutos.");
  const followUpEnabled=opt.enabled===true && Boolean(botTestPhone) && businessHours.length>0;
  const followUp={enabled:followUpEnabled,delayMinutes,enabledAt:followUpEnabled
    ? (previous.followUp?.enabled && previous.followUp.enabledAt && previous.botTestPhone===botTestPhone ? previous.followUp.enabledAt : new Date().toISOString()) : ""};
  let profile = input.profile===undefined ? previous.profile : validateChatCompanyProfile(input.profile);
  if(profile&&input.profile!==undefined&&reviewer){
    const requested=(input.profile as {learnedFaqs?:Array<{id?:unknown;reviewRequested?:unknown}>}).learnedFaqs;
    const ids=Array.isArray(requested)?requested.filter(r=>r&&r.reviewRequested===true&&typeof r.id==="string").map(r=>String(r.id)):[];
    const learned=mergeKnowledgeReview(previous.profile?.learnedFaqs??[],profile.learnedFaqs??[],previous.profile?.knowledgeHistory??[],ids,reviewer);
    profile={...profile,learnedFaqs:learned.rows,knowledgeGovernance:true,knowledgeHistory:learned.history};
  }
  const serviceLevel = input.serviceLevel===undefined ? previous.serviceLevel : validateServiceLevel(input.serviceLevel);
  const autonomous = validateAutonomousConfig(input.autonomous===undefined?previous.autonomous:input.autonomous);
  const payload = { companyId, autonomous, ...(profile ? {profile} : {}), ...(serviceLevel ? {serviceLevel} : {}), revision: previous.revision + 1, botEnabled, botActivatedAt, botTestPhone, businessHours, followUp, companyName: String(input.companyName || "").trim().slice(0, 100), greeting: String(input.greeting || "").trim().slice(0, 500), quickReplies: validateChatQuickReplies(input.quickReplies === undefined ? previous.quickReplies || defaultChatQuickReplies : input.quickReplies), flows: validateChatAutomationFlows(input.flows === undefined ? previous.flows || [] : input.flows) };
  const result = await commitJsonState(databaseFetch, db.url, tenantHeaders(db.key), settingsId(companyId), previous.revision ? previous as unknown as Record<string, unknown> : null, payload);
  if (!result.ok) throw new Error("Não foi possível salvar. Atualize a configuração e tente novamente.");
  return payload;
}
