import { resolutionSubjects, lastHumanReplyAt, openComplaintUpdates, type ChatConversation } from "./chatdesk-local.ts";
import { unansweredChats } from "./chatdesk-next-action.ts";

const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit",
});

// Stable daily ordering lets supervisors revisit the same sample on the same queue.
function reviewRank(day: string, chat: ChatConversation) {
  let hash = 2166136261;
  for (const character of [chat.companyId, chat.phone, day].join("|")) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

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
  const reviewSample = today ? conversations.filter(chat => {
    const incoming = chat.queueActivity?.incoming ?? chat.messages.findLast(message => message.direction === "in");
    const reply = chat.queueActivity ? chat.queueActivity.humanReplyAt : lastHumanReplyAt(chat);
    return incoming && reply && Date.parse(reply) >= Date.parse(incoming.at) && Date.parse(reply) <= now;
  }).map(chat => ({chat,rank:reviewRank(today,chat)}))
    .sort((a,b) => a.rank - b.rank || a.chat.phone.localeCompare(b.chat.phone))
    .slice(0,5).map(row => row.chat) : [];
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
  const subjects = new Map<string,{subject:string;closed:number;reopened:number;chats:ChatConversation[]}>();
  for (const chat of conversations) {
    for (const entry of chat.queueActivity?.resolutionSubjects ?? resolutionSubjects(chat.messages)) {
      const key = entry.subject.toLocaleLowerCase("pt-BR");
      const group = subjects.get(key) ?? {subject:entry.subject,closed:0,reopened:0,chats:[]};
      group.closed += entry.closed;
      group.reopened += entry.reopened;
      group.chats.push(chat);
      subjects.set(key,group);
    }
  }
  const reopenings = [...subjects.values()].sort((a,b) => b.reopened/b.closed - a.reopened/a.closed ||
    b.closed - a.closed || a.subject.localeCompare(b.subject,"pt-BR"));
  return {reopenings, reviewSample, decisions, today, longest, transferred, meanMinutes, waitingCount:waiting.length};
}
