import { applyChatCommand, type BusinessDay, type ChatActor, type ChatConversation, type ChatSector } from "./chatdesk-local.ts";
import { planQueueDistribution, type QueueAssignment, type ServiceLevelSettings } from "./chatdesk-service-level.ts";

const sectors: ChatSector[] = ["Geral", "Técnico", "Financeiro", "Comercial", "PMOC"];

/** Ator interno usado só pela distribuição e pelo encerramento automáticos (aparece no histórico da conversa). */
export const automationActor: ChatActor = { username: "distribuicao.automatica", displayName: "Distribuição automática", role: "Administrador", sectors, writeSectors: sectors, canWrite: true, admin: true };

/** Conversas que já saíram do robô (ou sem robô), sem responsável e aguardando a empresa. */
export function autoDistributionPlan(chats: readonly ChatConversation[], nowMs: number, settings: ServiceLevelSettings | undefined, botEnabled: boolean, hours?: readonly BusinessDay[], limit = 10): QueueAssignment[] {
  if (!settings?.autoDistribute) return [];
  const eligible = chats.filter(chat => !chat.optOut && chat.stage !== "Concluído" && (Boolean(chat.assignee) || !botEnabled || chat.botPaused || Boolean(chat.assistantHandoffAt)));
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

/** Re-read exact eligibility on every compare-and-set attempt, not on the stale queue projection. */
export function applyPlannedQueueAssignment(current:ChatConversation|null,planned:ChatConversation|undefined,step:QueueAssignment,settings:ServiceLevelSettings|undefined,botEnabled:boolean,nowMs:number,requestId:string,hours?:readonly BusinessDay[]){
 if(!current||!planned||current.companyId!==planned.companyId||current.phone!==step.phone||current.phone!==planned.phone||
    current.revision!==planned.revision||current.sector!==planned.sector||current.sector!==step.sector||current.assignee||
    !autoDistributionPlan([current],nowMs,settings,botEnabled,hours).length||
    !settings?.agents.some(agent=>agent.username===step.username&&agent.sectors.includes(current.sector)))return null;
 return applyChatCommand(current,automationActor,{requestId,action:"assign",text:step.username},new Date(nowMs).toISOString()).chat;
}

export function applyPlannedQueueClose(current:ChatConversation|null,planned:ChatConversation|undefined,settings:ServiceLevelSettings|undefined,nowMs:number,requestId:string){
 if(!current||!planned||current.companyId!==planned.companyId||current.phone!==planned.phone||
    current.revision!==planned.revision||!autoClosePlan([current],nowMs,settings).length)return null;
 return applyChatCommand(current,automationActor,{requestId,action:"stage",stage:"Concluído"},new Date(nowMs).toISOString()).chat;
}
