import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import type {ChatConversation, ChatMessage} from "./chatdesk-local.ts";

const pending=(message:ChatMessage)=>message.direction==="out"&&message.actor==="local-assistant"&&message.status==="processing"&&!message.providerMessageId&&!message.deliveryStatus;

function unsentMarker(message:ChatMessage,status:string,text:string):ChatMessage{
 const {hoursNoticeFor:_notice, ...rest}=message;
 return {...rest,direction:"event",status,text};
}

/** The operator hold and the delivery authorization compete on the same chat revision. */
export function cancelPendingAutomaticReplies(chat:ChatConversation):ChatConversation{
 return {...chat,messages:chat.messages.map(message=>pending(message)
  ?unsentMarker(message,"blocked-human","Resposta automática não enviada: atendimento pausado para a equipe.")
  :message)};
}

export function markAutomaticReplyBlocked(chat:ChatConversation|null,id:string,status:"blocked-context"|"blocked-optout"):ChatConversation|null{
 if(!chat||!chat.messages.some(message=>message.id===id&&pending(message)))return null;
 return {...chat,messages:chat.messages.map(message=>message.id===id&&pending(message)
  ?unsentMarker(message,status,status==="blocked-optout"?"Resposta automática não enviada: o cliente pediu a interrupção.":"Resposta automática não enviada: o contexto do atendimento mudou.")
  :message)};
}

/** Called only inside changeChat (compare-and-swap), immediately before transport. */
export function authorizeAutomaticDelivery(
 chat:ChatConversation|null,id:string,
 expectedHandoffAt?:string,
 now=new Date().toISOString(),
):ChatConversation|null{
 if(!chat||chat.assignee||chat.optOut||chat.stage==="Concluído")return null;
 // Only an assistant-created, still-current handoff can acknowledge the transfer
 // or supplement an unassigned conversation. A staff hold always clears this.
 if(expectedHandoffAt?(!chat.botPaused||chat.assistantHandoffAt!==expectedHandoffAt):chat.botPaused)return null;
 const message=chat.messages.find(item=>item.id===id&&pending(item));
 if(!message)return null;
 return {...chat,messages:chat.messages.map(item=>item===message?{...item,status:"dispatching",dispatchAt:now}:item)};
}

/** Undo only the temporary pause caused by the exact provider echo of this
 * accepted automatic message. A real human hold, newer revision, unrelated
 * echo, opt-out or technical owner must never be cleared. */
export function clearVerifiedAutomaticEchoHold(current:ChatConversation,next:ChatConversation|null,id:string,providerId:string|undefined,exactEcho:boolean,now=Date.now()){
 if(!next||!providerId||!exactEcho)return next;
 const proof=current.assistantEchoHold;
 if(proof?.providerId!==providerId||proof.botId!==id||proof.revision!==current.revision||!current.botPaused||current.assignee||current.optOut||current.assistantHandoffAt||current.stage==="Concluído"||activeTechnicalChatOwner(current,now))return next;
 const accepted=next.messages.find(m=>m.id===id&&m.direction==="out"&&m.status==="accepted"&&m.providerMessageId===providerId);
 if(!accepted)return next;
 const resumed={...next,botPaused:false};delete resumed.assistantEchoHold;return resumed;
}
