import {isChatAttended} from "./chatdesk-next-action.ts";
import {chatQueuePriority,type ChatConversation} from './chatdesk-local.ts';
/** Counts only the already authorized, loaded queue. Never implies the entire tenant history. */
/** The same human-response rule powers the overview, waiting filter and queue CTA.
 * Explicit opt-outs remain in the inbox but must not prompt another contact. */
export function humanWaitingChats(items: readonly ChatConversation[], nowMs:number){
 if(!Number.isFinite(nowMs)||nowMs<=0)return [];
 return items.flatMap(chat=>{
  const priority=chatQueuePriority(chat,nowMs);
  if(chat.optOut||!priority.waiting)return [];
  return [{chat,elapsedMinutes:priority.waitingMinutes}];
 }).sort((a,b)=>b.elapsedMinutes-a.elapsedMinutes||a.chat.phone.localeCompare(b.chat.phone));
}

export function chatdeskSummary(items:ChatConversation[],nowMs:number){
 const day=(value:number)=>new Date(value).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
 const today=day(nowMs);
 return {waiting:humanWaitingChats(items,nowMs).length,unassigned:items.filter(item=>item.stage!=='Concluído'&&!isChatAttended(item)&&!item.assignee?.trim()).length,today:items.filter(item=>Number.isFinite(Date.parse(item.updatedAt))&&day(Date.parse(item.updatedAt))===today).length};
}

export type ChatdeskQueueSnapshot = ReturnType<typeof chatdeskSummary> & {total:number;complete:boolean};
export function loadedChatdeskQueue(items:ChatConversation[], nowMs:number, hasMore:boolean):ChatdeskQueueSnapshot {
 return {...chatdeskSummary(items,nowMs),total:items.length,complete:!hasMore};
}
