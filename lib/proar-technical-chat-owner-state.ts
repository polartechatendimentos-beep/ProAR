import type {ChatConversation} from "./chatdesk-local.ts";
export type TechnicalChatOwner={reference:string;ownerKey:string;name:string;botId:string;handoffAt:string;claimedAt:number;expiresAt:number};
export function activeTechnicalChatOwner(chat:Pick<ChatConversation,"technicalRelayOwner"|"botPaused"|"stage"|"optOut"|"assistantHandoffAt"|"assignee">,now:number){
 const owner=chat.technicalRelayOwner;
 return owner&&Number.isFinite(now)&&Number.isFinite(owner.expiresAt)&&owner.expiresAt>now&&chat.botPaused&&!chat.optOut&&chat.stage!=="Concluído"&&!chat.assignee&&chat.assistantHandoffAt===owner.handoffAt?owner:null;
}
export function centralTechnicalActionBlocked(chat:ChatConversation,action:string,now:number){
 return Boolean(activeTechnicalChatOwner(chat,now)&&["claim","assign","transfer","stage","bot","send","markAnswered","markAttended","reopenAttended","consent"].includes(action));
}
