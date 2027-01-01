import type {ChatConversation,ChatActor} from "./chatdesk-local.ts";
import {isChatAttended} from "./chatdesk-next-action.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
import {technicalHandoffReview} from "./chatdesk-operational-next-step.ts";
export function followUpDueAt(date:string,time:string):string|null{
 if(!validAgendaDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const at=Date.parse(date+"T"+time+":00-03:00");
 return Number.isFinite(at)?new Date(at).toISOString():null;
}
export function followUpStatus(chat:ChatConversation,now:number):"overdue"|"pending"|null{
 if(chat.followUpTask?.status!=="Pendente")return null;
 const at=Date.parse(chat.followUpTask.dueAt);
 return Number.isFinite(at)&&Number.isFinite(now)&&at<=now?"overdue":"pending";
}
export function mayCreateFollowUp(chat:ChatConversation):boolean{
 return !chat.optOut&&chat.stage!=="Concluído"&&!isChatAttended(chat)&&chat.followUpTask?.status!=="Pendente";
}
export function canFinishFollowUp(chat:ChatConversation,actor:Pick<ChatActor,"username"|"admin"|"writeSectors">):boolean{
 const task=chat.followUpTask;
 return Boolean(task?.status==="Pendente"&&(actor.admin||task.ownerUsername===actor.username||task.ownerUsername==="team:"+chat.sector&&actor.writeSectors.includes(chat.sector)));
}

export function followUpOverview(chats:readonly ChatConversation[],now:number){
 let pending=0,overdue=0,technicalPending=0,technicalClaimed=0;
 for(const chat of chats){
  const status=followUpStatus(chat,now);if(status)pending++;if(status==="overdue")overdue++;
  const handoff=technicalHandoffReview(chat,now);
  if(handoff?.state==="claimed")technicalClaimed++;
  else if(handoff)technicalPending++;
 }
 return {pending,overdue,technicalPending,technicalClaimed};
}
