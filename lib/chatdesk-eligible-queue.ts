import {chatQueuePriority,canReadChat,type ChatActor,type ChatConversation} from "./chatdesk-local.ts";

/** Recommend only actionable conversations visible to the current operator. */
export function eligibleChatQueue(items: readonly ChatConversation[], actor: ChatActor, companyId: string, now: number, excludedPhone?: string) {
  if (!actor.canWrite || !companyId || !Number.isFinite(now)) return [];
  return items.flatMap(chat=>{
    if (chat.companyId!==companyId || chat.phone===excludedPhone || chat.optOut || chat.stage==="Concluído" ||
        !canReadChat(actor,chat) || (!actor.admin&&!actor.writeSectors.includes(chat.sector)) ||
        (chat.assignee && chat.assignee!==actor.username)) return [];
    const priority=chatQueuePriority(chat,now);
    if (!priority.waiting && !priority.deliveryIssue) return [];
    return [{chat,priority}];
  }).sort((a,b)=>a.priority.band-b.priority.band ||
    Number(b.chat.assignee===actor.username)-Number(a.chat.assignee===actor.username) ||
    b.priority.waitingMinutes-a.priority.waitingMinutes ||
    a.chat.phone.localeCompare(b.chat.phone));
}
