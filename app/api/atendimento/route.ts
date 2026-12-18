import { queueLinkedUnit, queueVisitNotice, type ActionState } from "../../../lib/chatdesk-actions";
import { hasMessageFilters } from "../../../lib/chatdesk-text-search";
import { NextRequest, NextResponse } from "next/server";
import { chatAccess, listChats, searchVisibleChats, readChat, changeChat, chatSettings, saveChatSettings, chatDb } from "../../../lib/chatdesk-store";
import { applyChatCommand, ChatPendingChanged, chatQueueSummary, canReadChat, canRetryChatMessage, localTriage, localOrderDraft } from "../../../lib/chatdesk-local";
import { assertActiveWhatsAppCompany } from "../../../lib/evolution-tenant";
import { completeChatSend } from "../../../lib/chatdesk-delivery";
import { dispatchEvolutionJob, evolutionSendHistory } from "../../../lib/evolution-jobs";
import { hasPermission, sessionFromRequest } from "../../../lib/permissions";
import { databaseFetch } from "../../../lib/supabase-rest";
import { tenantHeaders } from "../../../lib/tenant-rest";

export const runtime = "nodejs";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access) return sessionFromRequest(request)
    ? reply({ error: "Esta conta não tem acesso à Central desta empresa." }, 403)
    : reply({ error: "Entre no ProAR para acessar a Central de Atendimento." }, 401);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const phone = request.nextUrl.searchParams.get("phone");
    if (phone) {
      const chat = await readChat(access.companyId, phone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Atendimento indisponível para este usuário." }, 404);
      const { pendingDeliveryReceipts: _pending, ...visibleChat } = chat;
      return reply({ chat: { ...visibleChat, requests: [] }, assistant: localTriage(chat.messages.filter(message => message.direction === "in").at(-1)?.text || ""), orderDraft: localOrderDraft(chat) });
    }
    const offset = Number(request.nextUrl.searchParams.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return reply({ error: "Página inválida." }, 400);
    if (request.nextUrl.searchParams.has("search")) {
      const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
      const params = request.nextUrl.searchParams;
      const query = (params.get("search") || "").trim();
      const filters = { from: params.get("from") || "", to: params.get("to") || "", media: params.get("media") || "", sender: (params.get("sender") || "").trim() };
      if (query.length > 200 || filters.sender.length > 100 || [filters.from, filters.to].some(date => date && !isDate(date))
        || (filters.from && filters.to && filters.from > filters.to) || !["", "foto", "áudio", "vídeo", "documento"].includes(filters.media)
        || !(query || hasMessageFilters(filters))) return reply({ error: "Informe uma busca ou filtros válidos." }, 400);
      const page = await searchVisibleChats(access.companyId, access.actor, offset, query, filters);
      return reply({ ...page, companyId: access.companyId, username: access.actor.username, sectors: access.actor.sectors });
    }
    const [queue, settings] = await Promise.all([listChats(access.companyId, access.actor, offset), chatSettings(access.companyId)]);
    if (queue.items.length && hasPermission(access.session, "os.visualizar") && hasPermission(access.session, "clientes.visualizar")) {
      try {
        const db = await chatDb(access.companyId);
        const stateId = db.dedicated ? "main" : access.companyId;
        const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(stateId)}&limit=1`, { headers: tenantHeaders(db.key), cache: "no-store" });
        const state = response.ok ? (await response.json())[0]?.payload as (ActionState & { _companyId?: string }) | undefined : undefined;
        if (state && (!state._companyId || state._companyId === access.companyId) && Array.isArray(state.customers) && Array.isArray(state.serviceOrders)) {
          const now = new Date();
          for (const chat of queue.items) {
            if (!chat.queueActivity) continue;
            chat.queueActivity.visit = queueVisitNotice(state, chat, now);
            chat.queueActivity.linkedUnit = queueLinkedUnit(state, chat);
          }
        }
      } catch { /* The inbox remains available while the agenda is unavailable. */ }
    }
    const history = access.actor.admin ? await evolutionSendHistory(access.companyId) : [];
    return reply({ ...queue, actor: access.actor, companyId: access.companyId, settings, history, assistantMode: "local-rules" });
  } catch { return reply({ error: "Não foi possível carregar a central. Confira a sessão e a base da empresa." }, 503); }
}
export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" || (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin)) return reply({ error: "Origem inválida." }, 403);
  const access = chatAccess(request);
  if (!access) return reply({ error: "Não autorizado." }, 403);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const raw = await request.text();
    if (raw.length > 60000) return reply({ error: "Solicitação muito grande." }, 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "Solicitação inválida." }, 400);
    if (body.action === "settings") {
      if (!access.actor.admin) return reply({ error: "Somente o administrador configura o assistente." }, 403);
      const settings = await saveChatSettings(access.companyId, { revision: Number(body.revision), botEnabled: body.botEnabled === true, botTestPhone: body.botTestPhone, companyName: String(body.companyName || ""), greeting: String(body.greeting || ""), quickReplies: body.quickReplies, flows: body.flows, businessHours:body.businessHours, followUp:body.followUp, profile:body.profile });
      return reply({ settings, saved: true });
    }
    const phone = String(body.phone || "");
    const command = { requestId: String(body.requestId || ""), action: String(body.action || ""), text: String(body.text || ""), sector: String(body.sector || ""), stage: String(body.stage || ""), paused: body.paused, orderId: String(body.orderId || ""), inboundId: typeof body.inboundId === "string" ? body.inboundId : undefined, dueAt: typeof body.dueAt === "string" ? body.dueAt : undefined, messageId: typeof body.messageId === "string" ? body.messageId : undefined, quoteId: typeof body.quoteId === "string" ? body.quoteId : undefined,
      complaint: body.complaint,
      transferReason: typeof body.transferReason === "string" ? body.transferReason : undefined,
      transferSummary: typeof body.transferSummary === "string" ? body.transferSummary : undefined,
      commitment: typeof body.commitment === "string" ? body.commitment : undefined,
      sourceNoteId: typeof body.sourceNoteId === "string" ? body.sourceNoteId : undefined,
      taskOwner: typeof body.taskOwner === "string" ? body.taskOwner : undefined,
      transferId: typeof body.transferId === "string" ? body.transferId : undefined,
      returnOf: typeof body.returnOf === "string" ? body.returnOf : undefined,
    };
    if (command.action === "linkOrder") {
      if (!hasPermission(access.session, "os.visualizar")) return reply({ error: "Sem permissão para consultar OS." }, 403);
      const db = await chatDb(access.companyId);
      const stateId = db.dedicated ? "main" : access.companyId;
      const response = await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(stateId)}&limit=1`, { headers: tenantHeaders(db.key), cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível consultar a OS.");
      const rows = await response.json();
      const state = rows[0]?.payload;
      if ((state?._companyId && state._companyId !== access.companyId) || !state?.serviceOrders?.some((order: { id: string }) => order.id === command.orderId)) return reply({ error: "A OS não foi encontrada nesta empresa." }, 400);
    }
    const committed = await changeChat(access.companyId, phone, previous => {
      if (!previous) throw new Error("Atendimento não encontrado.");
      const result = applyChatCommand(previous, access.actor, command, new Date().toISOString());
      return result.replay ? null : result.chat;
    });
    if (command.action === "markAnswered" && committed.chat) {
      return reply({ saved: true, item: chatQueueSummary(committed.chat) });
    }
    if (!committed.changed) return reply({ replay: true, message: "Esta solicitação já foi registrada. Confira o histórico." });
    if (command.action === "send" || command.action === "retrySend") {
      const outbound = committed.chat!.messages.find(message => message.id === command.requestId)!;
      const quoted = outbound.replyToId && committed.chat!.messages.find(message => message.direction === "in" && message.id === outbound.replyToId);
      let status = "unknown", providerMessageId: string | undefined;
      try {
        const result = await dispatchEvolutionJob(access.companyId, `chat:${phone}:${command.requestId}`, phone, outbound.text,
          outbound.retryOfId ? async () => {
            const current = await readChat(access.companyId, phone);
            if (!current) return false;
            const original = current.messages.find(message => message.id === outbound.retryOfId);
            return Boolean(original && canRetryChatMessage({
              ...current, messages: current.messages.filter(message => message.id !== outbound.id),
            }, access.actor, original));
          } : undefined, quoted ? { id: quoted.id, text: quoted.text } : undefined);
        status = result.status;
        if (result.status === "accepted") providerMessageId = result.messageId;
      } catch { /* Persist uncertain result; never retry an ambiguous send automatically. */ }
      await changeChat(access.companyId, phone, previous => completeChatSend(previous, command.requestId, status, providerMessageId));
      return reply({ status, message: status === "blocked-context" ? "O reenvio foi cancelado porque a conversa ou a confirmação mudou." : status === "accepted" ? "Mensagem aceita pelo servidor. A entrega depende da confirmação do WhatsApp." : "Envio sem confirmação. Confira o WhatsApp e o histórico antes de reenviar." });
    }
    return reply({ saved: true });
  } catch (error) { return reply({ error: error instanceof Error ? error.message : "Não foi possível salvar o atendimento." }, error instanceof ChatPendingChanged ? 409 : 400); }
}
