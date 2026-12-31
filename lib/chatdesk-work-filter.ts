import {isChatAttended} from "./chatdesk-next-action.ts";
import type { ChatConversation } from "./chatdesk-local";

export const workFilters = {
  all: "Todas as situações", attended:"Atendidos", unread: "Não lidas", pinned: "Fixadas",
  unassigned: "Sem responsável",
  overdue: "Retorno vencido",
  sla: "SLA fora do prazo",
  delivery: "Problema no envio",
} as const;

export type WorkFilter = keyof typeof workFilters;
export type InboxQuickView="all"|"waiting"|"unread"|"pinned";
export function matchesInboxQuickView(view:InboxQuickView, flags:{waiting:boolean;unread:boolean;pinned:boolean}){
 return view==="all"||flags[view];
}

export function overdueReturn(chat: ChatConversation, now: number) {
  const task = chat.followUpTask;
  return task?.status === "Pendente" && Date.parse(task.dueAt) < now;
}

export function matchesWorkFilter(chat: ChatConversation, filter: WorkFilter, now: number, deliveryIssue: boolean, slaBreached = false, unread=false) {
  if(filter==="attended")return isChatAttended(chat);
  if(isChatAttended(chat)&&filter!=="overdue")return false;
  switch (filter) {
    case "unread": return unread;
    case "pinned": return Boolean(chat.pinnedAt);
    case "unassigned": return chat.stage !== "Concluído" && !chat.assignee?.trim();
    case "sla": return slaBreached;
    case "overdue": return overdueReturn(chat, now);
    case "delivery": return deliveryIssue;
    case "all": return true;
  }
}
