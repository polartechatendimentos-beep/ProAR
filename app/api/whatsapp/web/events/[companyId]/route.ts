import { recordWhatsAppSync } from "../../../../../../lib/chatdesk-channel-store";
import { chronologicalMessages, insertObservedMessage, isDelayedInbound } from "../../../../../../lib/chatdesk-event-order";
import { companyProfileFaq, configuredChatDepartment, configuredChatGreeting, welcomeMenuReply } from "../../../../../../lib/chatdesk-company-profile";
import { authorizeAutomaticDelivery, markAutomaticReplyBlocked } from "../../../../../../lib/chatdesk-automatic-hold";
import { recordAppointmentReply } from "../../../../../../lib/chatdesk-appointment-reply";
import { NextRequest, NextResponse } from "next/server";
import { validChatWebhookToken, parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery, canReplyToNewInbound } from "../../../../../../lib/chatdesk-events";
import { requiredSecret } from "../../../../../../lib/security-env";
import { assertActiveWhatsAppCompany, evolutionConnection, tenantEvolutionAutomationEnabled } from "../../../../../../lib/evolution-tenant";
import { isMarketingRefusal, revokeMarketingConsent } from "../../../../../../lib/chatdesk-marketing-consent";
import { changeChat, chatSettings } from "../../../../../../lib/chatdesk-store";
import { localTriage, matchChatAutomation, explainChatAutomationMatch, isRecentAutomaticReplyEcho, eventReplyPlan, pilotReplyPlan, handoffSupplementPlan, businessHoursNotice, recordIntakeReply, updateServiceIntake, type ChatConversation } from "../../../../../../lib/chatdesk-local";
import { applyChatDeliveryReceipt, completeChatSend } from "../../../../../../lib/chatdesk-delivery";
import { dispatchEvolutionJob } from "../../../../../../lib/evolution-jobs";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: NextRequest, context: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await context.params;
  try {
    if (!validChatWebhookToken(companyId, requiredSecret("PROAR_TENANT_MASTER_KEY"), request.headers.get("x-proar-webhook-secret") || "")) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    if (Number(request.headers.get("content-length") || 0) > 300000) return NextResponse.json({ error: "Evento muito grande." }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 300000) return NextResponse.json({ error: "Evento muito grande." }, { status: 413 });
    const body = JSON.parse(raw);
    await assertActiveWhatsAppCompany(companyId);
    const connection = await evolutionConnection(companyId);
    if (!connection) return NextResponse.json({ error: "Instância indisponível." }, { status: 403 });
    if (body.instance !== connection.config.instance) return NextResponse.json({ error: "Instância inválida." }, { status: 403 });
    const events = chronologicalMessages(parseEvolutionInbound(body, connection.config.instance));
    const outgoingEvents = parseEvolutionOutbound(body, connection.config.instance);
    const receipts = parseEvolutionDelivery(body, connection.config.instance);
    for (const receipt of receipts) await changeChat(companyId, receipt.phone, current => applyChatDeliveryReceipt(current, receipt));
    let outgoingInserted = 0;
    for (const event of outgoingEvents) {
      const result = await changeChat(companyId, event.phone, previous => {
        if (previous?.messages.some(message => message.providerMessageId === event.id || message.id === event.id)) return null;
        const next: ChatConversation = previous ? structuredClone(previous) : { companyId, phone: event.phone, name: event.phone, sector: "Geral", stage: "Novo contato", assignee: "", revision: 0, botPaused: false, optOut: false, messages: [], requests: [], updatedAt: event.at };
        next.messages = insertObservedMessage(next.messages, { id: event.id, direction: "out", actor: "WhatsApp Web", status: "observed", text: event.text, at: event.at, providerMessageId: event.id, ...(event.replyToId ? {replyToId:event.replyToId}:{}), ...(event.mediaKind ? {mediaKind:event.mediaKind}:{}), ...(event.mediaFileName ? {mediaFileName:event.mediaFileName}:{}) });
        next.updatedAt = new Date().toISOString();
        return next;
      });
      if (result.changed) outgoingInserted++;
    }
    if (!events.length) {
      if (outgoingEvents.length || receipts.length) await recordWhatsAppSync(companyId).catch(() => {});
      return NextResponse.json({ received: 0, outgoing: outgoingEvents.length, outgoingInserted, receipts: receipts.length });
    }
    const settings = await chatSettings(companyId);
    for (const event of events) {
      const triage = localTriage(event.text);
      const sector = configuredChatDepartment(settings.profile, triage.sector);
      const pilot = Boolean(settings.botEnabled && settings.botActivatedAt && settings.botTestPhone && settings.botTestPhone === event.phone
        && process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED === "true");
      // The test number remains a strict allowlist. With no test number,
      // use the contextual planner for eligible new customer messages too.
      const contextual = Boolean(settings.botEnabled && settings.botActivatedAt && (!settings.botTestPhone || pilot)
        && process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED === "true");
      const freshContext = contextual && canReplyToNewInbound({activatedAt:settings.botActivatedAt!,testPhone:settings.botTestPhone,eventAt:event.at,phone:event.phone,text:event.text,acceptNewTurns:true});
      const freshPilot = pilot && freshContext;
      const result = await changeChat(companyId, event.phone, previous => {
        if (previous?.messages.some(message => message.id === event.id && message.direction === "in")) return null;
        if (previous && previous.messages.length >= 1500) throw new Error("Histórico cheio.");
        const next: ChatConversation = previous ? structuredClone(previous) : { companyId, phone: event.phone, name: event.name, sector, stage: "Novo contato", assignee: "", revision: 0, botPaused: false, optOut: false, messages: [], requests: [], updatedAt: event.at };
        const delayed = isDelayedInbound(next.messages, event.at);
        const echo = isRecentAutomaticReplyEcho(next.messages, event);
        next.optOut ||= triage.optOut;
        if (triage.optOut || isMarketingRefusal(event.text)) {
          const revoked = revokeMarketingConsent(next, "local-assistant", new Date().toISOString(), "customer_optout", event);
          if (revoked) {
            next.marketingConsent = revoked.marketingConsent;
            next.marketingConsentHistory = revoked.marketingConsentHistory;
          }
        }
        const contextualDetail = settings.botEnabled && settings.botActivatedAt && (!settings.botTestPhone || settings.botTestPhone === event.phone)
          && triage.sector === "Geral" && previous?.messages.some(message => message.direction === "out" && message.actor === "local-assistant"
            && Date.now() - Date.parse(message.at) < 30 * 60_000);
        if (!delayed && !echo && !next.assignee && !next.botPaused && !contextualDetail) next.sector = sector;
        if (!delayed && !echo && next.stage === "Concluído") { next.stage = "Novo contato"; delete next.intake; }
        next.messages = insertObservedMessage(next.messages, { id: event.id, direction: "in", text: event.text, at: event.at, ...(event.replyToId ? { replyToId: event.replyToId } : {}), ...(event.mediaKind ? { mediaKind: event.mediaKind } : {}), ...(event.mediaFileName ? { mediaFileName: event.mediaFileName } : {}), ...(freshPilot && !delayed && !echo ? { pilotTurn: true } : {}) });
        if (freshContext && !delayed && !echo && !next.optOut && !next.assignee && (!next.botPaused || next.assistantHandoffAt)) next.intake = updateServiceIntake(next.intake, next.messages, event.id);
        next.updatedAt = new Date().toISOString();
        return next;
      });
      // Runs on redelivery too: if the chat write succeeded but the agenda failed, retry safely.
      const chat = result.chat;
      const botId = `local:${event.id}`;
      // A verified redelivery can repair a failed reservation, not an uncertain send.
      const newest = chat?.messages.findLast(message => message.direction === "in");
      const repairReservation = !result.changed && freshContext && newest?.id === event.id && (!pilot || newest.pilotTurn)
        && !chat?.messages.some(message => message.id === botId);
      const delayed = isDelayedInbound(chat?.messages ?? [], event.at);
      const echo = isRecentAutomaticReplyEcho(chat?.messages ?? [], event);
      const mayReply = !delayed && !echo && (result.changed || repairReservation);
      let appointmentHandled = false, agendaFailed = false;
      try { appointmentHandled = !delayed && !echo && !triage.optOut && await recordAppointmentReply(companyId, event); }
      catch (error) {
        // Continue only if we can durably flag this new conversation for staff.
        if (!freshContext || !mayReply || chat?.assignee || (chat?.botPaused && !chat.assistantHandoffAt) || chat?.optOut) throw error;
        agendaFailed = true;
      }
      const recentBot = chat?.messages.some(message => message.direction === "out" && message.actor === "local-assistant" && Date.now() - Date.parse(message.at) < 300000);
      if ((appointmentHandled && !freshContext) || !mayReply || !chat || !settings.botEnabled || chat.optOut || (chat.botPaused && (!freshContext || !chat.assistantHandoffAt)) || chat.assignee) continue;
      if (settings.botActivatedAt) {
        if (process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED !== "true" || !canReplyToNewInbound({
          activatedAt: settings.botActivatedAt, testPhone: settings.botTestPhone,
          eventAt: event.at, phone: event.phone, text: event.text, acceptNewTurns: contextual,
        })) continue;
      } else if (recentBot || !await tenantEvolutionAutomationEnabled(companyId)) continue;
      // Reserve ownership in the conversation as well as in the outbox. A human
      // claim that wins the optimistic write prevents this automatic response.
      const reserved = await changeChat(companyId, event.phone, current => {
        if (!current || current.assignee || (current.botPaused && (!freshContext || !current.assistantHandoffAt)) || current.optOut || current.messages.some(message => message.id === botId)) return null;
        if (current.messages.findLast(message => message.direction === "in")?.id !== event.id || isDelayedInbound(current.messages, event.at)) return null;
        const canApplyRule = !current.botPaused && !triage.urgent && !appointmentHandled && !agendaFailed;
        const menu = canApplyRule && freshContext && settings.profile?.welcomeMenu
          ? welcomeMenuReply(settings.companyName, current.messages, event) : null;
        const match = canApplyRule && !menu ? matchChatAutomation(settings.flows,event.text,current.sector) : null;
        const basePlan = current.botPaused ? handoffSupplementPlan(current, event.id, Date.now(), appointmentHandled, agendaFailed)
          : settings.botActivatedAt
          ? contextual ? pilotReplyPlan(current.messages, event.id, settings.botActivatedAt, Date.now(), agendaFailed, appointmentHandled, current.intake)
            : eventReplyPlan(current.messages, event.id, settings.botActivatedAt)
          : current.messages.some(message => message.direction === "out" && message.actor === "local-assistant" && Date.now() - Date.parse(message.at) < 300000)
            ? null : {key: "", reply: triage.reply, first: true, handoff: false};
        const faq = !menu && !current.botPaused && !match && !triage.urgent && !appointmentHandled && !agendaFailed && (!basePlan?.handoff || basePlan.key==="handoff")
          ? companyProfileFaq(settings.profile,event.text) : null;
        // The FAQ only replaces a valid response for a new message; it does not bypass freshness or ownership.
        const plan = menu ?? (basePlan && faq ? {...basePlan,...faq,handoff:false} : basePlan);
        if (!plan) return null;
        const flow = plan.handoff ? null : match;
        const automationReason = flow ? explainChatAutomationMatch(flow,event.text,current.sector) : undefined;
        const introduction = settings.botActivatedAt
          ? configuredChatGreeting(settings.profile,settings.companyName)+"\n"
          : `*Assistente automático${settings.companyName ? ` — ${settings.companyName}` : ""}:*\n`;
        const notice = freshContext && !triage.urgent ? businessHoursNotice(settings.businessHours) : null;
        const showNotice = notice && !current.messages.some(message=>message.hoursNoticeFor===notice.key);
        const text = (plan.first ? introduction + (settings.greeting ? settings.greeting + "\n\n" : "") : "")
          + (showNotice ? notice.text + "\n\n" : "") + (flow && !plan.handoff ? flow.response : plan.reply);
        const next = structuredClone(current);
        const at = new Date().toISOString();
        if (menu?.sector) next.sector = configuredChatDepartment(settings.profile,menu.sector);
        if (flow) {
          if(flow.targetSector)next.sector=configuredChatDepartment(settings.profile,flow.targetSector);
          if(flow.targetStage)next.stage=flow.targetStage;
          if(flow.addTags?.length)next.tags=[...new Set([...(next.tags||[]),...flow.addTags])].slice(0,20);
        }
        if (plan.handoff) {
          next.assistantHandoffAt = at;
          next.botPaused = true;
        }
        next.messages.push({ id: botId, direction: "out", text, actor: "local-assistant", at, status: "processing", assistantReplyKey: plan.key, ...(automationReason ? {automationReason:{...automationReason,routedSector:next.sector,routedStage:next.stage}} : {}), ...(showNotice ? {hoursNoticeFor:notice.key} : {}), ...("nudge" in plan && plan.nudge ? { assistantNudge: true } : {}) });
        return next;
      });
      const reservedMessage = reserved.chat?.messages.find(message => message.id === botId);
      if (!reserved.changed || !reservedMessage) continue;
      let status = "unknown", providerMessageId: string | undefined;
      const expectedHandoffAt=reserved.chat?.assistantHandoffAt &&
        (reserved.chat.assistantHandoffAt===reservedMessage.at||reservedMessage.assistantReplyKey?.startsWith("suplemento:"))
        ?reserved.chat.assistantHandoffAt:undefined;
      try {
        const sent=await dispatchEvolutionJob(companyId,`chatbot:${event.phone}:${event.id}`,event.phone,reservedMessage.text,async()=>
          (await changeChat(companyId,event.phone,current => {
            if (!current || isDelayedInbound(current.messages, event.at)) return null;
            return authorizeAutomaticDelivery(current, botId, expectedHandoffAt);
          })).changed);
        status=sent.status;
        if(sent.status==="accepted")providerMessageId=sent.messageId;
      }catch { /* Keep an auditable uncertain result. */ }
      await changeChat(companyId, event.phone, current => {
        if(status==="blocked-context"||status==="blocked-optout")return markAutomaticReplyBlocked(current,botId,status);
        const next = completeChatSend(current, botId, status, providerMessageId);
        if (freshContext && status === "accepted" && next && !next.assignee && !next.optOut && next.stage!=="Concluído"
          && (expectedHandoffAt ? next.assistantHandoffAt===expectedHandoffAt : !next.botPaused)) {
          const newerTurn = next.messages.findLast(message => message.direction === "in")?.id !== event.id;
          const updated = recordIntakeReply(next.intake, reservedMessage.assistantReplyKey || "", reservedMessage.text, reservedMessage.at,
            Boolean(expectedHandoffAt && !reservedMessage.assistantReplyKey?.startsWith("suplemento:")));
          if (updated && newerTurn && next.intake) updated.lastQuestion = next.intake.lastQuestion;
          next.intake = updated;
        }
        return next;
      });
    }
    await recordWhatsAppSync(companyId).catch(() => {});
    return NextResponse.json({ received: events.length, outgoing: outgoingEvents.length, outgoingInserted, receipts: receipts.length });
  } catch { return NextResponse.json({ error: "Não foi possível registrar o evento." }, { status: 503 }); }
}
