import type { ChatConversation } from "./chatdesk-local";
import type { ServiceLevelState } from "./chatdesk-service-level";

export const workFilters = {
  all: "Todas as situações",
  unassigned: "Sem responsável",
  atRisk: "Prazo em risco ou estourado",
  overdue: "Retorno vencido",
  delivery: "Problema no envio",
} as const;

export type WorkFilter = keyof typeof workFilters;

export function overdueReturn(chat: ChatConversation, now: number) {
  const task = chat.followUpTask;
  return task?.status === "Pendente" && Date.parse(task.dueAt) < now;
}

/**
 * `slaState` só é usado no filtro de prazo: quem chama calcula o nível de serviço
 * da conversa (chatServiceLevel) e repassa o estado.
 */
export function matchesWorkFilter(chat: ChatConversation, filter: WorkFilter, now: number, deliveryIssue: boolean, slaState?: ServiceLevelState) {
  switch (filter) {
    case "unassigned": return chat.stage !== "Concluído" && !chat.assignee?.trim();
    case "atRisk": return chat.stage !== "Concluído" && (slaState === "em risco" || slaState === "estourado");
    case "overdue": return overdueReturn(chat, now);
    case "delivery": return deliveryIssue;
    case "all": return true;
  }
}
