import { authorizeAutomaticDelivery, markAutomaticReplyBlocked } from "./chatdesk-automatic-hold";
import { chatSettings, changeChat, readChat } from "./chatdesk-store";
import { completeChatSend } from "./chatdesk-delivery";
import { dispatchVerifiedEvolutionJob,evolutionJobId } from "./evolution-jobs";
import {crmConversationOrigin} from "./proar-crm-evidence";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {resolveTenantDb,tenantHeaders} from "./tenant-rest";
import {databaseFetch} from "./supabase-rest";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import type { ChatMessage } from "./chatdesk-local";
import { followUpText, isPilotFollowUpEnabled, planPilotFollowUp } from "./chatdesk-follow-up-plan";

export async function runPilotFollowUp(companyId: string) {
  if (process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED !== "true") return null;
  const settings = await chatSettings(companyId);
  if (settings.companyId !== companyId || !isPilotFollowUpEnabled(settings, Date.now())) return null;
  const to = settings.botTestPhone!;
  const chat=await readChat(companyId,to),candidate=planPilotFollowUp(chat,settings,Date.now()),origin=chat&&crmConversationOrigin(chat);
  if(!chat||!candidate||!origin||origin.channel!=="principal"||await isWhatsAppContactBlocked(companyId,to))return null;
  if(!await resolveVerifiedSender(companyId,origin,async(id,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch),verifiedWhatsAppOrigin))return null;
  const sourceId=`pilot-followup:${to}:${candidate.inputId}`,db=await resolveTenantDb(companyId);
  if(!db.url||!db.key)return null;
  const prior=await databaseFetch(db.url+"/rest/v1/proar_state?id=eq."+encodeURIComponent(evolutionJobId(companyId,sourceId))+"&select=id&limit=1",{headers:tenantHeaders(db.key),cache:"no-store"});
  if(!prior.ok)return null;const rows=await prior.json();if(!Array.isArray(rows)||rows.length)return null;
  const message: ChatMessage = {
    id: candidate.id, origin, direction: "out", text: followUpText, actor: "local-assistant",
    at: new Date().toISOString(), status: "processing", assistantReplyKey: "lembrete:piloto",
  };
  const reserved = await changeChat(companyId, to, current => {
    if (!current || current.revision!==chat.revision || !crmConversationOrigin(current,origin) || planPilotFollowUp(current, settings, Date.now())?.id !== candidate.id) return null;
    return { ...current, messages: [...current.messages, message], updatedAt: message.at };
  });
  if (!reserved.changed) return null;
  let status = "unknown";
  let providerMessageId: string | undefined;
  try {
    const result = await dispatchVerifiedEvolutionJob(companyId, sourceId, origin,to, message.text, async () => {
      if (process.env.PROAR_EVOLUTION_AUTOMATION_ENABLED !== "true") return false;
      const latest = await chatSettings(companyId);
      if (latest.revision !== settings.revision) return false;
      return (await changeChat(companyId,to,current=>
        current&&crmConversationOrigin(current,origin)&&planPilotFollowUp(current,latest,Date.now(),message)?.id===candidate.id
          ?authorizeAutomaticDelivery(current,message.id):null)).changed;
    });
    status = result.status;
    if (status === "accepted"&&"messageId" in result&&typeof result.messageId==="string") providerMessageId = result.messageId; else if(status==="accepted"||status==="duplicate")status="unknown";
  } catch { /* Leave an auditable record, never retry an uncertain send. */ }
  await changeChat(companyId, to, current => {
    if(status==="blocked-context"||status==="blocked-optout")return markAutomaticReplyBlocked(current,message.id,status)??completeChatSend(current,message.id,status);
    return completeChatSend(current, message.id, status, providerMessageId);
  });
  return status;
}
