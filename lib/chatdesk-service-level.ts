import {isChatAttended, latestChatInbound} from "./chatdesk-next-action.ts";
// Acordo de nível de serviço (SLA) e distribuição da fila da Central de Atendimento.
// Referências de mercado: políticas de SLA por prioridade (Zendesk), entitlements/milestones
// e roteamento por habilidade com menor carga (Salesforce Omni-Channel), atribuição automática
// de tickets (HubSpot Help Desk). Tudo aqui é cálculo puro: não envia mensagens nem grava dados.
import { chatQueuePriority, chatSectors, validateBusinessHours, firstHumanUnansweredAt, type BusinessDay, type ChatConversation, type ChatSector } from "./chatdesk-local.ts";

export type ServiceLevelAgent = { username: string; displayName: string; sectors: ChatSector[] };
export type ServiceLevelCalendar = { closedDates: string[]; breaks: BusinessDay[] };
export type ServiceLevelSettings = {
  calendar?: ServiceLevelCalendar;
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
export type ServiceLevelState = "sem pendência" | "no prazo" | "em risco" | "estourado" | "não calculado";
export type ChatServiceLevel = {
  state: ServiceLevelState;
  targetMinutes: number;
  /** Minutos dentro do horário de atendimento desde a mensagem do cliente sem resposta. */
  elapsedMinutes: number | null;
  /** Espera corrida, independente da meta de expediente. */
  elapsedWallMinutes: number;
  /** Negativo quando o prazo já passou. */
  remainingMinutes: number | null;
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

/** Uma configuração ausente ou inválida nunca vira prazo corrido. */
export function businessMinutesBetween(startMs: number, endMs: number, hours: readonly BusinessDay[] | undefined, calendar?: ServiceLevelCalendar): number | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs || endMs-startMs > 3660*86400000) return null;
  let days: BusinessDay[];
  try { days = validateBusinessHours(hours); calendar=validateServiceLevelCalendar(calendar); } catch { return null; }
  if (!days.length) return null;
  if (endMs === startMs) return 0;
  const offset = SAO_PAULO_OFFSET_MINUTES * minute;
  const localStart = startMs + offset, localEnd = endMs + offset;
  const dayMs = 24 * 60 * minute;
  const closed = new Set(calendar?.closedDates || []);
  let total = 0;
  for (let dayStart = Math.floor(localStart / dayMs) * dayMs; dayStart < localEnd; dayStart += dayMs) {
    const date = new Date(dayStart);
    if (closed.has(date.toISOString().slice(0,10))) continue;
    const weekday = date.getUTCDay();
    for (const row of days.filter(item => item.day === weekday)) {
      const open = dayStart + clockMinutes(row.opens) * minute, close = dayStart + clockMinutes(row.closes) * minute;
      const from = Math.max(open, localStart), to = Math.min(close, localEnd);
      if (to <= from) continue;
      let minutes = to-from;
      for (const pause of calendar?.breaks.filter(item=>item.day === weekday) || []) {
        const pauseFrom=dayStart+clockMinutes(pause.opens)*minute, pauseTo=dayStart+clockMinutes(pause.closes)*minute;
        minutes-=Math.max(0,Math.min(to,pauseTo)-Math.max(from,pauseFrom));
      }
      total += Math.max(0,minutes);
    }
  }
  return Math.floor(total / minute);
}

export function chatServiceLevel(chat: ChatConversation, nowMs: number, settings: ServiceLevelSettings = defaultServiceLevel, hours?: readonly BusinessDay[]): ChatServiceLevel {
  const priority = chatQueuePriority(chat, nowMs);
  const urgent = Boolean(priority.urgent);
  const sectorTarget = settings.targets[chat.sector] ?? defaultServiceLevel.targets[chat.sector] ?? 30;
  const targetMinutes = urgent ? Math.min(settings.urgentMinutes, sectorTarget) : sectorTarget;
  if (!priority.waiting || chat.optOut) return { state: "sem pendência", targetMinutes, elapsedMinutes: 0, elapsedWallMinutes:0, remainingMinutes: targetMinutes, urgent };
  const since = Date.parse(chat.queueActivity?.humanUnansweredSince || (!chat.queueActivity ? firstHumanUnansweredAt(chat) : undefined) || latestChatInbound(chat)?.at || "");
  const elapsedWallMinutes = Number.isFinite(since)&&nowMs>=since ? Math.floor((nowMs-since)/minute) : priority.waitingMinutes;
  const elapsedMinutes = businessMinutesBetween(since, nowMs, hours, settings.calendar);
  if (elapsedMinutes === null) return { state:"não calculado", targetMinutes, elapsedMinutes:null, elapsedWallMinutes, remainingMinutes:null, urgent };
  const remainingMinutes = targetMinutes - elapsedMinutes;
  const state: ServiceLevelState = remainingMinutes < 0 ? "estourado" : elapsedMinutes >= targetMinutes * settings.warnRatio ? "em risco" : "no prazo";
  return { state, targetMinutes, elapsedMinutes, elapsedWallMinutes, remainingMinutes, urgent };
}

const span = (value: number) => value >= 60 ? `${Math.floor(value / 60)}h${String(value % 60).padStart(2, "0")}` : `${value} min`;
export function serviceLevelLabel(level: ChatServiceLevel) {
  if (level.state === "sem pendência") return "";
  if (level.remainingMinutes === null || level.state === "não calculado") return "SLA não calculado";
  return level.state === "estourado" ? `SLA estourado há ${span(-level.remainingMinutes)}` : `SLA: faltam ${span(level.remainingMinutes)}`;
}
export const serviceLevelWallLabel = (level:ChatServiceLevel) => "Espera corrida: "+span(level.elapsedWallMinutes);
export function serviceLevelDetail(level: ChatServiceLevel) {
  if (level.state==="sem pendência") return "";
  return `${serviceLevelWallLabel(level)} · ${level.elapsedMinutes===null?"Expediente ou período sem comprovação":`${span(level.elapsedMinutes)} úteis`}`;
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
    .sort((a,b) => Number(b.level.urgent)-Number(a.level.urgent) || (a.level.remainingMinutes!==null&&b.level.remainingMinutes!==null ? a.level.remainingMinutes-b.level.remainingMinutes : b.level.elapsedWallMinutes-a.level.elapsedWallMinutes) || a.chat.phone.localeCompare(b.chat.phone));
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
  const calendar = validateServiceLevelCalendar(raw.calendar);
  return { targets, urgentMinutes, warnRatio, agents, autoDistribute: raw.autoDistribute === true, autoCloseDays, ...(calendar?{calendar}:{}) };
}

export const isValidAssigneeUsername = (value: string) => usernamePattern.test(value);

export function validateServiceLevelCalendar(input: unknown): ServiceLevelCalendar | undefined {
  if (input===undefined || input===null) return undefined;
  if (typeof input!=="object" || Array.isArray(input)) throw new Error("Calendário do SLA inválido.");
  const raw=input as Record<string,unknown>;
  const closedDates=raw.closedDates??[];
  if (!Array.isArray(closedDates)||closedDates.length>366||closedDates.some(date=>typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)) throw new Error("Informe datas válidas de feriados e dias fechados.");
  const breaks=validateBusinessHours(raw.breaks??[]);
  return {closedDates:[...new Set(closedDates as string[])].sort(),breaks};
}
