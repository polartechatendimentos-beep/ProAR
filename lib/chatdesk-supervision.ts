import { openComplaintUpdates, type ChatConversation } from "./chatdesk-local.ts";
import { unansweredChats } from "./chatdesk-next-action.ts";

const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit",
});

export function supervisionIndicators(conversations: ChatConversation[], now: number) {
  const waiting = unansweredChats(conversations, now);
  const longest = waiting.slice(0, Math.ceil(waiting.length / 10));
  const transferred = conversations.filter(chat => chat.queueActivity?.transferDates
    ? chat.queueActivity.transferDates.length > 0
    : chat.messages.some(message => message.direction === "event" && message.transfer));
  const meanMinutes = longest.length
    ? Math.round(longest.reduce((sum, entry) => sum + (now - entry.at), 0) / longest.length / 60000)
    : null;
  const today = Number.isFinite(now) ? localDay.format(now) : "";
  const waitingForOwner = new Set(waiting.filter(({chat}) => !chat.assignee?.trim()).map(({chat}) => chat));
  const decisions = conversations.flatMap(chat => {
    if (!today || chat.stage === "Concluído") return [];
    const reasons: string[] = [];
    const update = chat.queueActivity ? chat.queueActivity.complaintUpdateDate : openComplaintUpdates(chat.messages)[0]?.complaint?.updateDate;
    if (update && update <= today) reasons.push("Conferir retorno prometido da reclamação");
    const task = chat.followUpTask;
    const due = task?.status === "Pendente" ? Date.parse(task.dueAt) : NaN;
    if (Number.isFinite(due) && localDay.format(due) <= today) reasons.push("Revisar tarefa de retorno");
    if (chat.queueActivity?.arrivedParts) reasons.push("Definir atendimento após chegada de peça");
    if (waitingForOwner.has(chat)) reasons.push("Atribuir responsável pela resposta");
    return reasons.length ? [{chat, reasons}] : [];
  });
  return {decisions, today, longest, transferred, meanMinutes, waitingCount:waiting.length};
}
