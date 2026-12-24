import type { ChatConversation } from "./chatdesk-local";

export const workFilters = {
  all: "Todas as situações",
  unassigned: "Sem responsável",
  overdue: "Retorno vencido",
  sla: "SLA fora do prazo",
  delivery: "Problema no envio",
} as const;

export type WorkFilter = keyof typeof workFilters;

export function overdueReturn(chat: ChatConversation, now: number) {
  const task = chat.followUpTask;
  return task?.status === "Pendente" && Date.parse(task.dueAt) < now;
}

export function matchesWorkFilter(chat: ChatConversation, filter: WorkFilter, now: number, deliveryIssue: boolean, slaBreached = false) {
  switch (filter) {
    case "unassigned": return chat.stage !== "Concluído" && !chat.assignee?.trim();
    case "sla": return slaBreached;
    case "overdue": return overdueReturn(chat, now);
    case "delivery": return deliveryIssue;
    case "all": return true;
  }
}
