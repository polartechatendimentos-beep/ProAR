import type { ChatConversation } from "./chatdesk-local";

import { isChatSnoozed, unansweredChats } from "./chatdesk-next-action.ts";

export const workFilters = {
  snoozed: "Adiadas",
  all: "Todas as situações",
  teamReply: "A equipe deve responder",
  customerReply: "Aguardando cliente",
  unassigned: "Sem responsável",
  overdue: "Retorno vencido",
  delivery: "Problema no envio",
} as const;

export type WorkFilter = keyof typeof workFilters;

export function overdueReturn(chat: ChatConversation, now: number) {
  const task = chat.followUpTask;
  return task?.status === "Pendente" && Date.parse(task.dueAt) < now;
}

export function matchesWorkFilter(chat: ChatConversation, filter: WorkFilter, now: number, deliveryIssue: boolean) {
  if (filter === "snoozed") return isChatSnoozed(chat, now);
  if (isChatSnoozed(chat, now)) return false;
  switch (filter) {
    case "teamReply": return unansweredChats([chat], now).length > 0;
    case "customerReply": return chat.stage === "Aguardando cliente" && !chat.optOut && unansweredChats([chat], now).length === 0;
    case "unassigned": return chat.stage !== "Concluído" && !chat.assignee?.trim();
    case "overdue": return overdueReturn(chat, now);
    case "delivery": return deliveryIssue;
    case "all": return true;
  }
}
