import {autonomousAllowed,autonomousConfirmationKind,confirmedOffer,planAutonomousReply,persistedAutonomousBooking,type AutonomousOffer,type AutonomousPlan} from "@/lib/proar-autonomous-plan";
import {loadAutonomousState,commitAutonomousBooking} from "@/lib/proar-autonomous-store";
import {refreshInboundCustomerMatch} from "@/lib/proar-inbound-customer-store";
import {prospectFolderReply} from "@/lib/chatdesk-prospect-reply";
import {recordProspectFolderReply} from "@/lib/chatdesk-prospect-reply-store";
import {isDedicatedProspectNumber} from "@/lib/proar-whatsapp-purpose";
import {isTechnicalRecipient} from "@/lib/proar-technical-recipients";
import {handleTechnicalInbound} from "@/lib/proar-technical-relay-delivery";
import {activeTechnicalChatOwner} from "@/lib/proar-technical-chat-owner-state";
import {notifyTechnicalHandoff} from "@/lib/proar-technical-transfer-store";
import {parseEvolutionReactions} from "@/lib/chatdesk-events";
import {applyProviderReaction} from "@/lib/whatsapp-message-actions";
import {originMatchesChat,verifiedWhatsAppOrigin,hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
import {preserveUnresolvedMessages} from "@/lib/chatdesk-unresolved-inbox";
import { companyProfileFaq, configuredChatDepartment, configuredChatGreeting, welcomeMenuReply } from "../../../../../../lib/chatdesk-company-profile";
import { authorizeAutomaticDelivery, markAutomaticReplyBlocked,holdForExternalOutbound,reconcileVerifiedExternalEcho } from "../../../../../../lib/chatdesk-automatic-hold";
import { recordAppointmentReply } from "../../../../../../lib/chatdesk-appointment-reply";
import { NextRequest, NextResponse, after } from "next/server";
import {notifyInboxInbound} from "../../../../../../lib/chatdesk-inbox-push-store";
import type {PushInbound} from "../../../../../../lib/chatdesk-inbox-push";
import { validChatWebhookToken, parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery, canReplyToNewInbound, evolutionInboundSkips, unresolvedEvolutionMessages } from "../../../../../../lib/chatdesk-events";
import { requiredSecret } from "../../../../../../lib/security-env";
import { assertActiveWhatsAppCompany, evolutionConnection, tenantEvolutionAutomationEnabled } from "../../../../../../lib/evolution-tenant";
import { isMarketingRefusal,revokeMarketingConsent } from "../../../../../../lib/chatdesk-marketing-consent";
import { changeChat, chatSettings } from "../../../../../../lib/chatdesk-store";
import { localTriage, matchChatAutomation, eventReplyPlan, pilotReplyPlan, handoffSupplementPlan, businessHoursNotice, recordIntakeReply, updateServiceIntake, type ChatConversation } from "../../../../../../lib/chatdesk-local";
import { applyChatDeliveryReceipt, completeChatSend } from "../../../../../../lib/chatdesk-delivery";
import { dispatchEvolutionJob,dispatchVerifiedEvolutionJob } from "../../../../../../lib/evolution-jobs";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: NextRequest, context: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await context.params;
  try {
    if (!validChatWebhookToken(companyId, requiredSecret("PROAR_TENANT_MASTER_KEY"), request.headers.get("x-proar-webhook-secret") || "")) {console.warn("chatdesk-webhook: unauthorized");return NextResponse.json({ error: "Não autorizado." }, { status: 401 });}
    if (Number(request.headers.get("content-length") || 0) > 300000) return NextResponse.json({ error: "Evento muito grande." }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 300000) return NextResponse.json({ error: "Evento muito grande." }, { status: 413 });
    const body = JSON.parse(raw);
    await assertActiveWhatsAppCompany(companyId);
    const connection = await evolutionConnection(companyId);
    if (!connection) return NextResponse.json({ error: "Instância indisponível." }, { status: 403 });
    if (body.instance !== connection.config.instance) {console.warn("chatdesk-webhook: instance_mismatch");return NextResponse.json({ error: "Instância inválida." }, { status: 403 });}
    const unresolved=unresolvedEvolutionMessages(body,connection.config.instance);
    await preserveUnresolvedMessages(companyId,"principal",connection.config.instance,unresolved);
    if(unresolved.length)console.warn("chatdesk-webhook: unresolved_private_conversation",{count:unresolved.length});
    const events = parseEvolutionInbound(body, connection.config.instance);
    const outgoingEvents = parseEvolutionOutbound(body, connection.config.instance);
    const receipts = parseEvolutionDelivery(body, connection.config.instance);
    const reactions=parseEvolutionReactions(body,connection.config.instance);
    const origin=events.length||outgoingEvents.length||receipts.length||reactions.length?await verifiedWhatsAppOrigin(connection.config,"principal"):{channel:"principal" as const,instance:connection.config.instance};
    let held=unresolved.length,heldInbound=0,heldOutbound=0;
    for(const reaction of reactions)await changeChat(companyId,reaction.phone,current=>originMatchesChat(current,origin)?applyProviderReaction(current,reaction,origin):null);
    for (const receipt of receipts) await changeChat(companyId, receipt.phone, current => originMatchesChat(current,origin)?applyChatDeliveryReceipt(current, receipt):null);
    for (const event of outgoingEvents) {
      const result=await changeChat(companyId,event.phone,previous=>{
      if(!originMatchesChat(previous,origin))return null;
      if (previous?.messages.some(message => message.providerMessageId === event.id || message.id === event.id)) return null;
      const next: ChatConversation = previous ? structuredClone(previous) : { companyId, phone: event.phone, name: event.phone, sector: "Geral", stage: "Novo contato", assignee: "", revision: 0, botPaused: false, optOut: false, messages: [], requests: [], updatedAt: event.at };
      next.messages.push({ id: event.id, origin, direction: "out", actor: "WhatsApp Web", text: event.text, at: event.at, providerMessageId: event.id, ...(event.replyToId ? {replyToId:event.replyToId}:{}), ...(event.mediaKind ? {mediaKind:event.mediaKind}:{}) , ...(event.mediaFileName?{mediaFileName:event.mediaFileName}:{}) });
      next.updatedAt = new Date().toISOString();
      return process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED==="true"?holdForExternalOutbound(next,event.id):next;
    });
      if(!originMatchesChat(result.chat,origin)){
        await preserveUnresolvedMessages(companyId,"principal",origin.instance,[{id:event.id,direction:"out",remote:event.phone+"@s.whatsapp.net",at:event.at,text:event.text,mediaKind:event.mediaKind,reason:"account_mismatch",accountNumber:origin.accountNumber}]);held++;heldOutbound++;
      }
    }
    if (!events.length) {if(!outgoingEvents.length&&!receipts.length)console.info("chatdesk-webhook: no_supported_events",{skipped:evolutionInboundSkips(body)});return NextResponse.json({ received: 0, outgoing: outgoingEvents.length-heldOutbound, receipts: receipts.length, held });}
    const settings = await chatSettings(companyId);
    const pushEvents:PushInbound[]=[];
    let pushScheduled=false;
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
        if(!originMatchesChat(previous,origin))return null;
        if (previous?.messages.some(message => message.id === event.id && message.direction === "in")) return null;
        if (previous && previous.messages.length >= 1500) throw new Error("Histórico cheio.");
        const next: ChatConversation = previous ? structuredClone(previous) : { companyId, phone: event.phone, name: event.name, sector, stage: "Novo contato", assignee: "", revision: 0, botPaused: false, optOut: false, messages: [], requests: [], updatedAt: event.at };
        next.optOut ||= triage.optOut;
        if(next.optOut&&next.followUpTask?.sourceRule==="agenda-waitlist"&&next.followUpTask.status==="Pendente")next.followUpTask={...next.followUpTask,status:"Concluída",completedAt:new Date().toISOString(),completedBy:"opt-out"};
        if(triage.optOut||isMarketingRefusal(event.text)){const revoked=revokeMarketingConsent(next,"local-assistant",new Date().toISOString(),"customer_optout",{id:event.id,at:event.at});if(revoked){next.marketingConsent=revoked.marketingConsent;next.marketingConsentHistory=revoked.marketingConsentHistory;}}
        const contextualDetail = settings.botEnabled && settings.botActivatedAt && (!settings.botTestPhone || settings.botTestPhone === event.phone)
          && triage.sector === "Geral" && previous?.messages.some(message => message.direction === "out" && message.actor === "local-assistant"
            && Date.now() - Date.parse(message.at) < 30 * 60_000);
        if (!next.assignee && !next.botPaused && !contextualDetail) next.sector = sector;
        if (next.stage === "Concluído") { next.stage = "Novo contato"; delete next.intake; }
        next.messages.push({ id: event.id, origin, direction: "in", text: event.text, at: event.at, ...(event.replyToId ? { replyToId: event.replyToId } : {}), ...(event.mediaKind ? { mediaKind: event.mediaKind } : {}), ...(event.mediaFileName?{mediaFileName:event.mediaFileName}:{}), ...(freshPilot ? { pilotTurn: true } : {}) });
        if (freshContext && !next.optOut && !next.assignee && (!next.botPaused || next.assistantHandoffAt)) next.intake = updateServiceIntake(next.intake, next.messages, event.id);
        next.updatedAt = new Date().toISOString();
        return next;
      });
      // Runs on redelivery too: if the chat write succeeded but the agenda failed, retry safely.
      const chat = result.chat;
      if(!originMatchesChat(chat,origin)){
        await preserveUnresolvedMessages(companyId,"principal",origin.instance,[{id:event.id,direction:"in",remote:event.phone+"@s.whatsapp.net",at:event.at,text:event.text,mediaKind:event.mediaKind,reason:"account_mismatch",accountNumber:origin.accountNumber}]);held++;heldInbound++;continue;
      }
      if(result.changed&&chat&&chat.companyId===companyId&&chat.phone===event.phone){
        const persisted=chat.messages.find(message=>message.direction==="in"&&message.id===event.id);
        if(persisted){
          pushEvents.push({phone:chat.phone,id:persisted.id,at:persisted.at,name:chat.name,text:persisted.text,mediaKind:persisted.mediaKind});
          if(!pushScheduled){
            pushScheduled=true;
            // The response and automation remain independent of push availability.
            try{after(async()=>{try{const outcome=await notifyInboxInbound(companyId,pushEvents);if(outcome==="not_confirmed")console.warn("chatdesk-push: fast_path_not_confirmed");}catch{console.warn("chatdesk-push: fast_path_failed");}});}catch{console.warn("chatdesk-push: fast_path_not_scheduled");}
          }
        }
      }
      // Reserved staff numbers receive internal alerts, not automatic customer replies.
      if(settings.profile?.technicalHandoffAlerts&&isTechnicalRecipient(settings.profile,event.phone)){
        if(origin.accountNumber&&!event.mediaKind&&process.env.PROAR_TECHNICAL_RELAY_ENABLED==="true")try{after(async()=>{try{await handleTechnicalInbound({companyId,phone:event.phone,origin:{...origin,accountNumber:origin.accountNumber!},id:event.id,text:event.text,at:Date.parse(event.at)});}catch{console.warn("technical-relay: command_not_confirmed");}});}catch{/* no fallback send */}
        continue;
      }
      // Direct, interested reply to an accepted prospecting folder: durable CRM write is independent of automatic answers.
      if(chat&&origin.accountNumber&&prospectFolderReply(chat,companyId,origin.accountNumber,event.id)?.interest){
        try{after(async()=>{try{await recordProspectFolderReply(companyId,event.phone,origin.accountNumber!,event.id);}catch{console.warn("prospect-reply: crm_not_confirmed");}});}catch{console.warn("prospect-reply: reconciliation_not_scheduled");}
      }
      // For a reconnected account, do not use an unverified historical context to generate an automatic reply.
      if(origin.accountNumber&&chat&&hasLegacyWhatsAppHistory(chat))continue;
      if(chat?.technicalRelayOwner&&activeTechnicalChatOwner(chat,Date.now()))continue;
      // Check the current ERP customer by the real sender phone before local or autonomous replies.
      const customerStorage=origin.accountNumber?await refreshInboundCustomerMatch(companyId,event.phone,origin,event.id,chat):undefined;
      if(isDedicatedProspectNumber(companyId,origin.accountNumber))continue; // Prospecção não executa atendimento geral automático.
      const botId = `local:${event.id}`;
      // A verified redelivery can repair a failed reservation, not an uncertain send.
      const newest = chat?.messages.findLast(message => message.direction === "in");
      const repairReservation = !result.changed && freshContext && newest?.id === event.id && (!pilot || newest.pilotTurn)
        && !chat?.messages.some(message => message.id === botId);
      const mayReply = result.changed || repairReservation;
      let appointmentHandled = false, agendaFailed = false;
      try { appointmentHandled = !triage.optOut && await recordAppointmentReply(companyId, event, origin); }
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
      let dynamicPlan:AutonomousPlan|null=null, dynamicRevision:number|undefined, plannedChatRevision:number|undefined, dynamicOrder:string|undefined, bookedOffer:AutonomousOffer|undefined;
      if(settings.autonomous?.enabled&&freshContext&&origin.accountNumber&&!triage.urgent&&!triage.complaint&&!appointmentHandled&&!agendaFailed&&autonomousAllowed(settings,chat,event.id,origin.accountNumber,Date.now())){
        const confirmationKind=autonomousConfirmationKind(event.text);
        const confirmation=confirmationKind==="code"||confirmationKind==="natural"&&Boolean(chat.autonomousOffer);
        try{
          if(confirmation){
            const offer=confirmedOffer(chat,event.id,origin.accountNumber);
            if(!offer)throw Error("Oferta não confirmada.");
            const orderId=await commitAutonomousBooking(companyId,event.phone,event.id,origin.accountNumber,offer);
            dynamicOrder=orderId;bookedOffer=offer;
            // The ERP write is already confirmed; retain an internal trace even
            // when a human claim wins the subsequent reply reservation.
            try{await changeChat(companyId,event.phone,current=>{
              if(!current||!originMatchesChat(current,origin)||current.messages.some(m=>m.id==="proar-ia-booking:"+offer.id))return null;
              const next=structuredClone(current);
              if(!next.orderId)next.orderId=orderId;
              next.messages.push({id:"proar-ia-booking:"+offer.id,direction:"event",actor:"ProAR IA",at:new Date().toISOString(),text:(offer.kind==="reschedule"?"Reagendamento confirmado na mesma OS: ":"Agendamento confirmado no ERP: ")+orderId});
              return next;
            });}catch{/* the authoritative OS remains available in the monitor */}
            dynamicPlan={key:"proar-ia:booked",reply:(offer.kind==="reschedule"?"Combinado! Sua visita foi reagendada na mesma OS para ":"Combinado! Sua visita ficou marcada para ")+offer.date.split("-").reverse().join("/")+" às "+offer.time+". Ordem de serviço "+orderId+". Obrigado!",first:false,handoff:false};
          }else{
            const storage=customerStorage??await loadAutonomousState(companyId);
            const pilotSettings={...settings,autonomous:{...settings.autonomous,selfServiceEnabled:process.env.PROAR_SELF_SERVICE_ENABLED==="true"&&settings.autonomous.selfServiceEnabled===true}};
            dynamicPlan=planAutonomousReply(storage.state,pilotSettings,chat,event.id,origin.accountNumber);
            dynamicRevision=storage.state._revision;plannedChatRevision=chat.revision;
          }
        }catch{
          if(confirmation)dynamicPlan={key:"proar-ia:booking-review",reply:"Ainda não consegui confirmar esse horário. Vou pedir à equipe que confira a agenda para você.",first:false,handoff:true};
        }
      }
      // Reserve ownership in the conversation as well as in the outbox. A human
      // claim that wins the optimistic write prevents this automatic response.
      const reserved = await changeChat(companyId, event.phone, current => {
        if (!current || current.assignee || (current.technicalRelayOwner&&activeTechnicalChatOwner(current,Date.now())) || (current.botPaused && (!freshContext || !current.assistantHandoffAt)) || current.optOut || current.messages.some(message => message.id === botId)) return null;
        if (current.messages.findLast(message => message.direction === "in")?.id !== event.id) return null;
        if(dynamicPlan?.key.startsWith("proar-ia:self-")&&current.revision!==plannedChatRevision)return null;
        const menu = !dynamicPlan && settings.profile?.welcomeMenu && freshContext && !current.botPaused && !triage.urgent && !triage.complaint && !appointmentHandled && !agendaFailed
          ? welcomeMenuReply(settings.companyName,current.messages,event) : null;
        let flow = !dynamicPlan && !menu && !current.botPaused && !triage.urgent && !triage.complaint && !appointmentHandled && !agendaFailed ? matchChatAutomation(settings.flows,event.text,current.sector) : undefined;
        const basePlan = dynamicPlan&&origin.accountNumber&&autonomousAllowed(settings,current,event.id,origin.accountNumber,Date.now())?dynamicPlan:current.botPaused ? handoffSupplementPlan(current, event.id, Date.now(), appointmentHandled, agendaFailed)
          : settings.botActivatedAt
          ? contextual ? pilotReplyPlan(current.messages, event.id, settings.botActivatedAt, Date.now(), agendaFailed, appointmentHandled, current.intake, settings.profile?.tone)
            : eventReplyPlan(current.messages, event.id, settings.botActivatedAt)
          : current.messages.some(message => message.direction === "out" && message.actor === "local-assistant" && Date.now() - Date.parse(message.at) < 300000)
            ? null : {key: "", reply: triage.reply, first: true, handoff: false};
        if(basePlan?.key.startsWith("tecnico:dialogo:"))flow=undefined;
        const faq = !dynamicPlan && !menu && !current.botPaused && !flow && !triage.urgent && !triage.complaint && !appointmentHandled && !agendaFailed && (!basePlan?.handoff || basePlan.key==="handoff")
          ? companyProfileFaq(settings.profile,event.text) : null;
        // The FAQ only replaces a valid response for a new message; it does not bypass freshness or ownership.
        if (!basePlan && !menu) return null;
        const plan = menu ?? (basePlan && faq ? {...basePlan,...faq,handoff:false} : basePlan);
        if (!plan) return null;
        const introduction = settings.botActivatedAt
          ? configuredChatGreeting(settings.profile,settings.companyName)+"\n"
          : `*Assistente automático${settings.companyName ? ` — ${settings.companyName}` : ""}:*\n`;
        const notice = freshContext && !triage.urgent ? businessHoursNotice(settings.businessHours) : null;
        const showNotice = notice && !current.messages.some(message=>message.hoursNoticeFor===notice.key);
        const previouslyIntroduced = current.messages.some(message=>message.direction==="out"&&message.actor==="local-assistant"&&message.status==="accepted"&&message.deliveryStatus!=="failed"&&message.origin?.accountNumber===origin.accountNumber&&message.origin?.instance===origin.instance&&message.origin?.channel===origin.channel&&Date.now()-Date.parse(message.at)>=0&&Date.now()-Date.parse(message.at)<24*60*60_000);
        const text = (plan.first && !previouslyIntroduced ? introduction + (settings.greeting ? settings.greeting + "\n\n" : "") : "")
          + (showNotice ? notice.text + "\n\n" : "") + (flow && !plan.handoff ? flow.response : plan.reply);
        const next = structuredClone(current);
        const at = new Date().toISOString();
        if (menu?.sector) next.sector=configuredChatDepartment(settings.profile,menu.sector);
        if (plan.key.startsWith("tecnico:dialogo:"))next.sector=configuredChatDepartment(settings.profile,"Técnico");
        if (flow) {
          if(flow.targetSector)next.sector=configuredChatDepartment(settings.profile,flow.targetSector);
          if(flow.targetStage)next.stage=flow.targetStage;
          if(flow.addTags?.length)next.tags=[...new Set([...(next.tags||[]),...flow.addTags])].slice(0,20);
        }
        if(dynamicPlan&&plan===dynamicPlan){if(["proar-ia:self-return","proar-ia:self-warranty"].includes(dynamicPlan.key))next.sector=configuredChatDepartment(settings.profile,"Técnico");else if(/^proar-ia:self-(?:payment|finance|fiscal)/.test(dynamicPlan.key))next.sector=configuredChatDepartment(settings.profile,"Financeiro");if(dynamicPlan.followUpTask){if(next.followUpTask?.status==="Pendente")return null;next.followUpTask=dynamicPlan.followUpTask;}if(dynamicPlan.waitlistTask){if(next.followUpTask?.status==="Pendente")return null;next.followUpTask=dynamicPlan.waitlistTask;}if(dynamicPlan.offer)next.autonomousOffer=dynamicPlan.offer;else if(dynamicPlan.key==="proar-ia:booked"||dynamicPlan.key==="proar-ia:booking-review"||dynamicPlan.key==="proar-ia:no-slot"){delete next.autonomousOffer;if(dynamicOrder&&!next.orderId)next.orderId=dynamicOrder;}}
        if (plan.handoff) {
          next.assistantHandoffAt = at;
          next.botPaused = true;
        }
        next.messages.push({ id: botId, origin, direction: "out", text, actor: "local-assistant", at, status: "processing", assistantReplyKey: plan.key, assistantDisposition:plan.handoff?"handoff":"continue", ...(dynamicPlan&&plan===dynamicPlan&&dynamicPlan.alternatives?{autonomousAlternatives:dynamicPlan.alternatives}:{}), ...(showNotice ? {hoursNoticeFor:notice.key} : {}), ...("nudge" in plan && plan.nudge ? { assistantNudge: true } : {}) });
        return next;
      });
      const reservedMessage = reserved.chat?.messages.find(message => message.id === botId);
      if (!reserved.changed || !reservedMessage) continue;
      let status = "unknown", providerMessageId: string | undefined;
      const expectedHandoffAt=reserved.chat?.assistantHandoffAt &&
        (reserved.chat.assistantHandoffAt===reservedMessage.at||reservedMessage.assistantReplyKey?.startsWith("suplemento:"))
        ?reserved.chat.assistantHandoffAt:undefined;
      try {
        const preflight=async()=>{
          const activeConnection=await evolutionConnection(companyId);
          if(!activeConnection)return false;
          const activeOrigin=await verifiedWhatsAppOrigin(activeConnection.config,"principal");
          if(reservedMessage.assistantReplyKey?.startsWith("proar-ia:")){
            if(reservedMessage.assistantReplyKey.startsWith("proar-ia:self-")&&(process.env.PROAR_SELF_SERVICE_ENABLED!=="true"||activeOrigin.instance!==origin.instance))return false;
            if(!activeOrigin.accountNumber||activeOrigin.accountNumber!==origin.accountNumber)return false;
            const latestSettings=await chatSettings(companyId);
            if(latestSettings.revision!==settings.revision||!latestSettings.autonomous?.enabled||!latestSettings.botEnabled)return false;
            if(bookedOffer){const latest=await loadAutonomousState(companyId);if(persistedAutonomousBooking(latest.state.serviceOrders,bookedOffer)?.id!==dynamicOrder)return false;}
            if(dynamicRevision!==undefined&&(await loadAutonomousState(companyId)).state._revision!==dynamicRevision)return false;
          }
          return (await changeChat(companyId,event.phone,current=>originMatchesChat(current,activeOrigin)&&(!reservedMessage.assistantReplyKey?.startsWith("proar-ia:")||current?.messages.findLast(m=>m.direction==="in")?.id===event.id)&&(!reservedMessage.assistantReplyKey?.startsWith("proar-ia:self-")||current?.revision===reserved.chat?.revision)?authorizeAutomaticDelivery(current,botId,expectedHandoffAt):null)).changed;
        };
        const sourceId=`chatbot:${event.phone}:${event.id}`;
        const sent=reservedMessage.assistantReplyKey?.startsWith("proar-ia:self-")?await dispatchVerifiedEvolutionJob(companyId,sourceId,origin,event.phone,reservedMessage.text,preflight):await dispatchEvolutionJob(companyId,sourceId,event.phone,reservedMessage.text,preflight);
        status=sent.status;
        if(sent.status==="accepted"&&"messageId" in sent&&typeof sent.messageId==="string")providerMessageId=sent.messageId;else if(sent.status==="accepted")status="unknown";
      }catch { /* Keep an auditable uncertain result. */ }
      await changeChat(companyId, event.phone, current => {
        if(status==="blocked-context"||status==="blocked-optout")return markAutomaticReplyBlocked(current,botId,status);
        const delivered=completeChatSend(current, botId, status, providerMessageId);
        const next=current?reconcileVerifiedExternalEcho(current,delivered,botId,providerMessageId):delivered;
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
      if(settings.profile?.technicalHandoffAlerts&&reservedMessage.assistantDisposition==="handoff"&&expectedHandoffAt===reservedMessage.at&&origin.accountNumber){
        try{after(async()=>{try{await notifyTechnicalHandoff(companyId,event.phone,botId,origin);}catch{console.warn("chatdesk: technical_handoff_alert_not_confirmed");}});}catch{console.warn("chatdesk: technical_handoff_alert_not_scheduled");}
      }
    }
    console.info("chatdesk-webhook: processed", {inbound:events.length});
    return NextResponse.json({ received: events.length-heldInbound, held });
  } catch {console.error("chatdesk-webhook: processing_failed");return NextResponse.json({ error: "Não foi possível registrar o evento." }, { status: 503 }); }
}
