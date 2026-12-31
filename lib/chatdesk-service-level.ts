import {isChatAttended} from "./chatdesk-next-action.ts";
// Acordo de nível de serviço (SLA) e distribuição da fila da Central de Atendimento.
// Referências de mercado: políticas de SLA por prioridade (Zendesk), entitlements/milestones
// e roteamento por habilidade com menor carga (Salesforce Omni-Channel), atribuição automática
// de tickets (HubSpot Help Desk). Tudo aqui é cálculo puro: não envia mensagens nem grava dados.
import { chatQueuePriority, chatSectors, type BusinessDay, type ChatConversation, type ChatSector } from "./chatdesk-local.ts";

export type ServiceLevelAgent = { username: string; displayName: string; sectors: ChatSector[] };
export type ServiceLevelSettings = {
  /** Minutos úteis para a primeira resposta humana, por setor. */
  targets: Record<ChatSector, number>;
  /** Meta para conversas marcadas como urgentes, em qualquer setor. */
  urgentMinutes: number;
  /** Fração da meta a partir da qual a conversa entra em risco (0,5 a 0,95). */
  warnRatio: number;
  /** Distribui sozinho as conversas que já saíram do robô e estão sem responsável. */
  autoDistribute?: boolean;
  /** Encerra conversas em que a última mensagem foi da empresa e o cliente não respondeu por N dias (0 = desligado). */
  autoCloseDays?: number;
  /** Atendentes que recebem conversas na distribuição automática, com seus setores. */
  agents: ServiceLevelAgent[];
};
export type ServiceLevelState = "sem pendência" | "no prazo" | "em risco" | "estourado";
export type ChatServiceLevel = {
  state: ServiceLevelState;
  targetMinutes: number;
  /** Minutos dentro do horário de atendimento desde a mensagem do cliente sem resposta. */
  elapsedMinutes: number;
  /** Negativo quando o prazo já passou. */
  remainingMinutes: number;
  urgent: boolean;
};

export const defaultServiceLevel: ServiceLevelSettings = {
  targets: { Geral: 30, Técnico: 15, Financeiro: 60, Comercial: 30, PMOC: 60 },
  urgentMinutes: 15,
  warnRatio: 0.75,
  agents: [],
};

const SAO_PAULO_OFFSET_MINUTES = -180; // Brasil sem horário de verão desde 2019.
const minute = 60_000;
const usernamePattern = /^[a-z0-9._@+-]{3,120}$/;

const clockMinutes = (value: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
};

/**
 * Minutos entre dois instantes contando só o horário de atendimento (fuso de São Paulo).
 * Sem horário cadastrado, conta o tempo corrido.
 */
export function businessMinutesBetween(startMs: number, endMs: number, hours: readonly BusinessDay[] | undefined) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
  const days = (hours || []).filter(row => Number.isInteger(row.day) && row.day >= 0 && row.day <= 6 && clockMinutes(row.closes) > clockMinutes(row.opens));
  if (!days.length) return Math.floor((endMs - startMs) / minute);
  const offset = SAO_PAULO_OFFSET_MINUTES * minute;
  const localStart = startMs + offset, localEnd = endMs + offset;
  const dayMs = 24 * 60 * minute;
  let total = 0;
  for (let dayStart = Math.floor(localStart / dayMs) * dayMs; dayStart < localEnd; dayStart += dayMs) {
    const weekday = new Date(dayStart).getUTCDay();
    for (const row of days.filter(item => item.day === weekday)) {
      const open = dayStart + clockMinutes(row.opens) * minute, close = dayStart + clockMinutes(row.closes) * minute;
      const from = Math.max(open, localStart), to = Math.min(close, localEnd);
      if (to > from) total += to - from;
    }
  }
  return Math.floor(total / minute);
}

export function chatServiceLevel(chat: ChatConversation, nowMs: number, settings: ServiceLevelSettings = defaultServiceLevel, hours?: readonly BusinessDay[]): ChatServiceLevel {
  const priority = chatQueuePriority(chat, nowMs);
  const urgent = Boolean(priority.urgent);
  const sectorTarget = settings.targets[chat.sector] ?? defaultServiceLevel.targets[chat.sector] ?? 30;
  const targetMinutes = urgent ? Math.min(settings.urgentMinutes, sectorTarget) : sectorTarget;
  if (!priority.waiting || chat.optOut) return { state: "sem pendência", targetMinutes, elapsedMinutes: 0, remainingMinutes: targetMinutes, urgent };
  const since = nowMs - priority.waitingMinutes * minute;
  const elapsedMinutes = businessMinutesBetween(since, nowMs, hours);
  const remainingMinutes = targetMinutes - elapsedMinutes;
  const state: ServiceLevelState = remainingMinutes < 0 ? "estourado" : elapsedMinutes >= targetMinutes * settings.warnRatio ? "em risco" : "no prazo";
  return { state, targetMinutes, elapsedMinutes, remainingMinutes, urgent };
}

/** Texto curto para o selo da fila: "faltam 12 min", "estourado há 1 h 05". */
export function serviceLevelLabel(level: ChatServiceLevel) {
  if (level.state === "sem pendência") return "";
  const span = (value: number) => value >= 60 ? `${Math.floor(value / 60)}h${String(value % 60).padStart(2, "0")}` : `${value} min`;
  return level.state === "estourado" ? `SLA estourado há ${span(-level.remainingMinutes)}` : `SLA: faltam ${span(level.remainingMinutes)}`;
}

export type QueueAssignment = { phone: string; username: string; displayName: string; sector: ChatSector; reason: string };

/**
 * Distribui conversas aguardando resposta e sem responsável entre os atendentes do setor,
 * sempre para quem está com menos conversas abertas (empate: ordem alfabética do usuário).
 * Atende primeiro as que estão mais perto de estourar o SLA.
 */
export function planQueueDistribution(chats: readonly ChatConversation[], nowMs: number, settings: ServiceLevelSettings, hours?: readonly BusinessDay[]): QueueAssignment[] {
  const agents = settings.agents.filter(agent => agent.sectors.length);
  if (!agents.length) return [];
  const load = new Map(agents.map(agent => [agent.username, 0]));
  for (const chat of chats) if (chat.assignee && load.has(chat.assignee) && chat.stage !== "Concluído" && !isChatAttended(chat)) load.set(chat.assignee, (load.get(chat.assignee) || 0) + 1);
  const pending = chats
    .filter(chat => !chat.assignee && !chat.optOut && chat.stage !== "Concluído" && !isChatAttended(chat))
    .map(chat => ({ chat, level: chatServiceLevel(chat, nowMs, settings, hours) }))
    .filter(entry => entry.level.state !== "sem pendência")
    .sort((a, b) => a.level.remainingMinutes - b.level.remainingMinutes || a.chat.phone.localeCompare(b.chat.phone));
  const plan: QueueAssignment[] = [];
  for (const { chat, level } of pending) {
    const candidates = agents.filter(agent => agent.sectors.includes(chat.sector));
    if (!candidates.length) continue;
    const agent = [...candidates].sort((a, b) => (load.get(a.username) || 0) - (load.get(b.username) || 0) || a.username.localeCompare(b.username))[0];
    load.set(agent.username, (load.get(agent.username) || 0) + 1);
    plan.push({ phone: chat.phone, username: agent.username, displayName: agent.displayName, sector: chat.sector, reason: `${chat.sector} · menor fila · ${serviceLevelLabel(level)}` });
  }
  return plan;
}

export function validateServiceLevel(input: unknown): ServiceLevelSettings {
  if (input === undefined || input === null) return structuredClone(defaultServiceLevel);
  if (typeof input !== "object" || Array.isArray(input)) throw new Error("Configuração de SLA inválida.");
  const raw = input as Record<string, unknown>;
  const rawTargets = (raw.targets && typeof raw.targets === "object" ? raw.targets : {}) as Record<string, unknown>;
  const targets = { ...defaultServiceLevel.targets };
  for (const sector of chatSectors) {
    if (rawTargets[sector] === undefined) continue;
    const value = Number(rawTargets[sector]);
    if (!Number.isInteger(value) || value < 5 || value > 2880) throw new Error(`Meta de ${sector}: informe de 5 a 2880 minutos.`);
    targets[sector] = value;
  }
  const urgentMinutes = raw.urgentMinutes === undefined ? defaultServiceLevel.urgentMinutes : Number(raw.urgentMinutes);
  if (!Number.isInteger(urgentMinutes) || urgentMinutes < 5 || urgentMinutes > 240) throw new Error("Meta de urgência: informe de 5 a 240 minutos.");
  const warnRatio = raw.warnRatio === undefined ? defaultServiceLevel.warnRatio : Number(raw.warnRatio);
  if (!Number.isFinite(warnRatio) || warnRatio < 0.5 || warnRatio > 0.95) throw new Error("Alerta de risco: use de 50% a 95% da meta.");
  const rawAgents = raw.agents === undefined ? [] : raw.agents;
  if (!Array.isArray(rawAgents) || rawAgents.length > 50) throw new Error("Cadastre até 50 atendentes na distribuição.");
  const seen = new Set<string>();
  const agents = rawAgents.map(item => {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const username = String(row.username || "").trim().toLocaleLowerCase("pt-BR");
    if (!usernamePattern.test(username)) throw new Error("Informe o usuário de login de cada atendente (3 a 120 caracteres, sem espaços).");
    if (seen.has(username)) throw new Error(`Atendente repetido: ${username}.`);
    seen.add(username);
    const sectors = Array.isArray(row.sectors) ? [...new Set(row.sectors.map(String))] : [];
    if (!sectors.length || sectors.some(sector => !chatSectors.includes(sector as ChatSector))) throw new Error(`Escolha ao menos um setor válido para ${username}.`);
    return { username, displayName: String(row.displayName || username).trim().slice(0, 80) || username, sectors: sectors as ChatSector[] };
  });
  const autoCloseDays = raw.autoCloseDays === undefined || raw.autoCloseDays === null || raw.autoCloseDays === "" ? 0 : Number(raw.autoCloseDays);
  if (!Number.isInteger(autoCloseDays) || autoCloseDays < 0 || autoCloseDays > 60) throw new Error("Encerramento automático: use de 0 (desligado) a 60 dias.");
  return { targets, urgentMinutes, warnRatio, agents, autoDistribute: raw.autoDistribute === true, autoCloseDays };
}

export const isValidAssigneeUsername = (value: string) => usernamePattern.test(value);
