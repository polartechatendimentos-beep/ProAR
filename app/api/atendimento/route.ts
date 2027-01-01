import {chatActorWithJobTitle} from "../../../lib/chatdesk-operator-identity-store";
import {displayChatMessage} from "@/lib/chatdesk-local";
import {directoryNamesForVisibleChats} from "@/lib/chatdesk-directory-name-store";
import {findWhatsAppTextQuote,type VerifiedWhatsAppQuote} from "@/lib/whatsapp-history-media";
import { createHash, randomUUID } from "node:crypto";
import { autoClosePlan, autoDistributionPlan, automationActor } from "@/lib/chatdesk-auto-distribution";
import { latestChatInbound } from "@/lib/chatdesk-next-action";
import { NextRequest, NextResponse } from "next/server";
import { chatAccess, listChats, readChat, changeChat, chatSettings, saveChatSettings, chatDb } from "../../../lib/chatdesk-store";
import { applyChatCommand, ChatPendingChanged, chatQueueSummary, canReadChat, localTriage, localOrderDraft } from "../../../lib/chatdesk-local";
import {originMatchesChat,verifiedWhatsAppOrigin,manualWhatsAppOriginAllowed,type WhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../lib/evolution-tenant";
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
    if (request.nextUrl.searchParams.has("avisos")) {
      const checkedAt=Date.now();
      const queue=await listChats(access.companyId,access.actor,0);
      const signals=queue.items.flatMap(chat=>{
        const incoming=latestChatInbound(chat);
        if(incoming?.direction!=="in"||!incoming.id)return [];
        const value=Date.parse(incoming.at);
        if(!Number.isFinite(value)||value>checkedAt+60_000)return [];
        return [{key:createHash("sha256").update(JSON.stringify([chat.phone,incoming.id])).digest("hex"),target:"",value}];
      });
      return reply({signals,checkedAt});
    }
    const phone = request.nextUrl.searchParams.get("phone");
    if (phone) {
      const chat = await readChat(access.companyId, phone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Atendimento indisponível para este usuário." }, 404);
      const [namedChat]=await directoryNamesForVisibleChats(access,[chat]);
      const { pendingDeliveryReceipts: _pending, ...visibleChat } = namedChat;
      return reply({ chat: { ...visibleChat, messages:chat.messages.map(displayChatMessage), requests: [] }, assistant: localTriage(chat.messages.filter(message => message.direction === "in").at(-1)?.text || ""), orderDraft: localOrderDraft(chat) });
    }
    const offset = Number(request.nextUrl.searchParams.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return reply({ error: "Página inválida." }, 400);
    const [initialQueue, settings] = await Promise.all([listChats(access.companyId, access.actor, offset), chatSettings(access.companyId)]);
    let queue = initialQueue;
    if (offset === 0 && access.actor.admin && (settings.serviceLevel?.autoDistribute || settings.serviceLevel?.autoCloseDays)) {
      // Automação da fila: roda quando a supervisão abre ou atualiza a Central; cada mudança passa pelas mesmas regras do comando manual.
      const nowMs = Date.now(), now = new Date(nowMs).toISOString();
      let changed = false;
      for (const phone of autoClosePlan(queue.items, nowMs, settings.serviceLevel)) {
        try { const done = await changeChat(access.companyId, phone, previous => previous ? applyChatCommand(previous, automationActor, { requestId: randomUUID(), action: "stage", stage: "Concluído" }, now).chat : null); changed ||= Boolean(done.changed); } catch { /* conversa mudou: tenta na próxima leitura */ }
      }
      for (const step of autoDistributionPlan(queue.items, nowMs, settings.serviceLevel, settings.botEnabled, settings.businessHours)) {
        try { const done = await changeChat(access.companyId, step.phone, previous => previous ? applyChatCommand(previous, automationActor, { requestId: randomUUID(), action: "assign", text: step.username }, now).chat : null); changed ||= Boolean(done.changed); } catch { /* assumida por alguém no meio do caminho */ }
      }
      if (changed) queue = await listChats(access.companyId, access.actor, offset);
    }
    const history = access.actor.admin ? await evolutionSendHistory(access.companyId) : [];
    const [items,operator]=await Promise.all([directoryNamesForVisibleChats(access,queue.items),chatActorWithJobTitle(access)]);
    return reply({ ...queue, items, actor: operator, companyId: access.companyId, settings, history, assistantMode: "local-rules" });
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
      const settings = await saveChatSettings(access.companyId, { revision: Number(body.revision), botEnabled: body.botEnabled === true, botTestPhone: body.botTestPhone, companyName: String(body.companyName || ""), greeting: String(body.greeting || ""), quickReplies: body.quickReplies, flows: body.flows, businessHours:body.businessHours, followUp:body.followUp, profile:body.profile, serviceLevel:body.serviceLevel, autonomous:body.autonomous },access.actor.username);
      return reply({ settings, saved: true });
    }
    const phone = String(body.phone || "");
    const command = { requestId: String(body.requestId || ""), action: String(body.action || ""), text: String(body.text || ""), sector: String(body.sector || ""), stage: String(body.stage || ""), paused: body.paused, orderId: String(body.orderId || ""), inboundId: typeof body.inboundId === "string" ? body.inboundId : undefined, dueAt: typeof body.dueAt === "string" ? body.dueAt : undefined, taskId:typeof body.taskId==="string"?body.taskId:undefined };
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
    let origin:WhatsAppOrigin|undefined,quoted:VerifiedWhatsAppQuote|undefined;
    if(command.action==="send"){
      const connection=await evolutionConnection(access.companyId);
      if(connection){
        origin=await verifiedWhatsAppOrigin(connection.config,"principal");
        if(body.quoteId!==undefined){
          if(typeof body.quoteId!=="string"||!["in","out"].includes(body.quoteDirection))return reply({error:"Citação inválida."},400);
          const current=await readChat(access.companyId,phone);
          if(!current||!origin.accountNumber||!originMatchesChat(current,origin)||!canReadChat(access.actor,current)||(!access.actor.admin&&!access.actor.writeSectors.includes(current.sector)))return reply({error:"Citação indisponível."},403);
          const matches=current.messages.filter(message=>message.id===body.quoteId&&message.direction===body.quoteDirection);
          if(matches.length!==1||matches[0].hiddenLocally||matches[0].remoteAction?.action==="deleteEveryone")return reply({error:"Mensagem não localizada."},404);
          quoted=await findWhatsAppTextQuote(connection.config,phone,matches[0]);
        }
      }
    }
    const messageActor=command.action==="send"?await chatActorWithJobTitle(access):access.actor;
    const committed = await changeChat(access.companyId, phone, previous => {
      if (!previous) throw new Error("Atendimento não encontrado.");
      if(command.action==="send"&&(!origin||!manualWhatsAppOriginAllowed(previous,origin,body.expectedAccountNumber,body.legacyConfirmed)))throw new Error("Confirme o número real e a origem do histórico antes de enviar. Nenhuma mensagem enviada.");
      const result = applyChatCommand(previous, messageActor, command, new Date().toISOString());
      if(result.replay)return null;
      if(command.action==="send"&&origin){const reserved=result.chat.messages.find(message=>message.id===command.requestId);if(reserved){reserved.origin=origin;if(quoted)reserved.replyToId=quoted.key.id;}}
      return result.chat;
    });
    if (command.action === "markAnswered" && committed.chat) {
      return reply({ saved: true, item: chatQueueSummary(committed.chat) });
    }
    if (!committed.changed) return reply({ replay: true, message: "Esta solicitação já foi registrada. Confira o histórico." });
    if (command.action === "send") {
      const outbound = committed.chat!.messages.find(message => message.id === command.requestId)!;
      let status = "unknown", providerMessageId: string | undefined;
      try {
        const result = await dispatchEvolutionJob(access.companyId, `chat:${phone}:${command.requestId}`, phone, outbound.text,async()=>{
          const connection=await evolutionConnection(access.companyId),current=await readChat(access.companyId,phone);
          if(!connection||!current||!origin?.accountNumber)return false;
          const liveOrigin=await verifiedWhatsAppOrigin(connection.config,"principal");
          return Boolean(liveOrigin.instance===origin.instance&&liveOrigin.accountNumber===origin.accountNumber&&originMatchesChat(current,liveOrigin));
        },quoted);
        status = result.status;
        if (result.status === "accepted") providerMessageId = result.messageId;
      } catch { /* Persist uncertain result; never retry an ambiguous send automatically. */ }
      await changeChat(access.companyId, phone, previous => {
        const next=completeChatSend(previous,command.requestId,status,providerMessageId);
        if(!next||!providerMessageId)return next;
        const duplicate=next.messages.find(message=>message.id!==command.requestId&&message.direction==="out"&&message.providerMessageId===providerMessageId);
        if(duplicate)next.messages=next.messages.filter(message=>message!==duplicate).map(message=>message.id===command.requestId?{...message,deliveryStatus:duplicate.deliveryStatus||message.deliveryStatus}:message);
        return next;
      });
      return reply({ status, message: status === "accepted" ? "Mensagem aceita pelo servidor. A entrega depende da confirmação do WhatsApp." : status==="blocked-context"?"Número de origem não confirmado. Nenhuma mensagem enviada.":"Envio sem confirmação. Confira o WhatsApp e o histórico antes de reenviar." });
    }
    if(command.action==="followUp"||command.action==="completeFollowUp"){
      const task=committed.chat?.followUpTask;
      const confirmed=command.action==="followUp"?task?.id===command.requestId&&task.status==="Pendente":Boolean(task?.status==="Concluída"&&(!command.taskId||task.id===command.taskId));
      if(!confirmed)return reply({error:"Alteração da tarefa não confirmada. Confira o histórico antes de repetir."},409);
      return reply({saved:true,message:command.action==="followUp"?"Tarefa de retorno salva. Nenhuma mensagem enviada.":"Tarefa de retorno concluída."});
    }
    return reply({ saved: true });
  } catch (error) { return reply({ error: error instanceof Error ? error.message : "Não foi possível salvar o atendimento." }, error instanceof ChatPendingChanged ? 409 : 400); }
}
