import {chatQueuePriority,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";
import {firstUnansweredChatMessage,chatDismissalIndex,isChatManuallyAnswered,isClosingThanks,latestChatInbound} from "./chatdesk-next-action.ts";

export const chatTriageViews=["all","mine","action","unassigned","resolved"] as const;
export type ChatTriageView=(typeof chatTriageViews)[number];

export function chatTriageState(chat:ChatConversation,now:number){
 const priority=chatQueuePriority(chat,now);
 const incoming=latestChatInbound(chat);
 const unansweredSince=chat.queueActivity?.unansweredSince??(!chat.queueActivity?firstUnansweredChatMessage(chat.messages.slice(chatDismissalIndex(chat)+1)):null);
 // Only standalone courtesy qualifies: an earlier unanswered request, delivery
 // problem or handoff always stays visible for triage.
 const courtesy=Boolean(isClosingThanks(incoming)&&!priority.urgent&&!priority.handoff&&!priority.followUp&&!priority.deliveryIssue
  && (!unansweredSince || unansweredSince===incoming?.at));
 const resolved=chat.stage==="Concluído"||(!priority.deliveryIssue&&(isChatManuallyAnswered(chat)||courtesy));
 return {resolved,action:!resolved&&(Boolean(priority.deliveryIssue)||(!chat.optOut&&priority.waiting)),unassigned:!resolved&&chat.stage!=="Concluído"&&!chat.assignee};
}
export function matchesChatTriage(chat:ChatConversation,view:ChatTriageView,now:number,username:string){
 if(view==="all")return true;
 if(view==="mine")return chat.assignee===username;
 return chatTriageState(chat,now)[view];
}

const mediaLabels={foto:"Foto",áudio:"Áudio",vídeo:"Vídeo",documento:"Documento"} as const;
export function chatAttachmentPreview(message?:ChatMessage){
 if(!message?.mediaKind||!Object.hasOwn(mediaLabels,message.mediaKind))return null;
 const label=mediaLabels[message.mediaKind];
 if(!label)return null;
 const text=String(message.text||"").trim();
 return {label,caption:/^mensagem sem texto\b/i.test(text)?"":text};
}
