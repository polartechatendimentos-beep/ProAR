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

/** Unknown fresh outbound traffic (operator, Meta agent, another integration)
 * must win over a queued assistant reply. Do not infer who sent it. Historical
 * synchronization never changes ownership. An in-flight echo can be reconciled
 * only with the exact provider ACK and unchanged ownership revision. */
export function holdForExternalOutbound(chat:ChatConversation,providerId:string,now=Date.now()){
 const echoes=chat.messages.filter(m=>m.direction==="out"&&m.actor==="WhatsApp Web"&&m.providerMessageId===providerId);
 const echo=echoes.length===1?echoes[0]:null,at=Date.parse(echo?.at||"");
 if(!echo?.origin?.accountNumber||!Number.isFinite(at)||now-at>15*60000||at>now+60000||chat.assignee||chat.optOut||chat.stage==="Concluído"||chat.botPaused&&!chat.assistantHandoffAt&&!chat.assistantEchoHold)return chat;
 const inFlight=chat.messages.filter(m=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="dispatching"&&!m.providerMessageId&&m.origin?.instance===echo.origin?.instance&&m.origin?.accountNumber===echo.origin?.accountNumber&&m.origin?.channel===echo.origin?.channel);
 const next={...chat,botPaused:true};delete next.assistantHandoffAt;delete next.assistantEchoHold;
 if(!chat.botPaused&&inFlight.length===1&&inFlight[0].text===echo.text&&!echo.mediaKind&&!echo.editedAt&&!echo.hiddenLocally)next.assistantEchoHold={providerId,botId:inFlight[0].id,revision:chat.revision+1};
 return cancelPendingAutomaticReplies(next);
}
export function reconcileVerifiedExternalEcho(current:ChatConversation,next:ChatConversation|null,id:string,providerId:string|undefined,now=Date.now()){
 if(!next||!providerId)return next;
 const sent=next.messages.filter(m=>m.id===id&&m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.providerMessageId===providerId),echoes=next.messages.filter(m=>m.id!==id&&m.direction==="out"&&m.actor==="WhatsApp Web"&&m.providerMessageId===providerId);
 if(sent.length!==1||echoes.length!==1)return next;
 const m=sent[0],e=echoes[0];
 if(!m.origin?.accountNumber||m.origin.accountNumber!==e.origin?.accountNumber||m.origin.instance!==e.origin?.instance||m.origin.channel!==e.origin?.channel||m.text!==e.text||e.mediaKind||e.editedAt||e.hiddenLocally)return next;
 const rank=(status:ChatMessage["deliveryStatus"])=>status==="read"?3:status==="delivered"?2:status==="failed"?1:0;
 const deliveryStatus=rank(e.deliveryStatus)>rank(m.deliveryStatus)?e.deliveryStatus:m.deliveryStatus;
 const merged={...next,messages:next.messages.filter(item=>item!==e).map(item=>item===m?{...item,deliveryStatus}:item)};
 return clearVerifiedAutomaticEchoHold(current,merged,id,providerId,true,now);
}
