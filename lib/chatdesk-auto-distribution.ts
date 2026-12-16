import { chatQueuePriority, type BusinessDay, type ChatActor, type ChatConversation, type ChatSector } from "./chatdesk-local.ts";
import { planQueueDistribution, type QueueAssignment, type ServiceLevelSettings } from "./chatdesk-service-level.ts";

const sectors: ChatSector[] = ["Geral", "Técnico", "Financeiro", "Comercial", "PMOC"];

/** Ator interno usado só pela distribuição e pelo encerramento automáticos (aparece no histórico da conversa). */
export const automationActor: ChatActor = { username: "distribuicao.automatica", displayName: "Distribuição automática", role: "Administrador", sectors, writeSectors: sectors, canWrite: true, admin: true };

export function autoAssignmentEligible(chat: ChatConversation, nowMs: number, botEnabled: boolean) {
  return !chat.assignee && !chat.optOut && chat.stage !== "Concluído" &&
    (!botEnabled || chat.botPaused || Boolean(chat.assistantHandoffAt)) &&
    chatQueuePriority(chat, nowMs).waiting;
}

/** Conversas que já saíram do robô (ou sem robô), sem responsável e aguardando a empresa. */
export function autoDistributionPlan(chats: readonly ChatConversation[], nowMs: number, settings: ServiceLevelSettings | undefined, botEnabled: boolean, hours?: readonly BusinessDay[], limit = 10): QueueAssignment[] {
  if (!settings?.autoDistribute) return [];
  // Preserve assigned conversations as workload input; the planner itself excludes them from candidates.
  const eligible = chats.filter(chat => Boolean(chat.assignee) || autoAssignmentEligible(chat, nowMs, botEnabled));
  return planQueueDistribution(eligible, nowMs, settings, hours).slice(0, limit);
}

/** Conversas paradas: última mensagem foi da empresa e o cliente não respondeu dentro do prazo. */
export function autoClosePlan(chats: readonly ChatConversation[], nowMs: number, settings: ServiceLevelSettings | undefined, limit = 20): string[] {
  const days = Number(settings?.autoCloseDays || 0);
  if (!(days > 0)) return [];
  const cutoff = nowMs - days * 86_400_000;
  return chats.filter(chat => {
    if (chat.stage === "Concluído" || chat.optOut) return false;
    if (chat.followUpTask?.status === "Pendente") return false;
    const last = chat.messages.at(-1);
    if (!last || last.direction !== "out") return false;
    const at = Date.parse(last.at);
    return Number.isFinite(at) && at < cutoff;
  }).slice(0, limit).map(chat => chat.phone);
}
