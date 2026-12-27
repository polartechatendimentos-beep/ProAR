import type {ChatConversation} from "./chatdesk-local.ts";
import type {RelayRecord} from "./proar-technical-relay-store";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {technicalDispatchMessageId,finishTechnicalDispatch,acceptedTechnicalRelayState} from "./proar-technical-dispatch-history.ts";
import {originMatchesChat,hasLegacyWhatsAppHistory} from "./whatsapp-account-origin.ts";
function same(chat:ChatConversation,record:RelayRecord,origin:WhatsAppOrigin){
 const owner=chat.technicalRelayOwner,c=record.state;
 return chat.companyId===record.companyId&&chat.phone===c.customerPhone&&(chat.channelId??"principal")===c.connection.channel&&origin.channel===c.connection.channel&&origin.instance===c.connection.instance&&origin.accountNumber===c.connection.accountNumber&&originMatchesChat(chat,origin)&&!hasLegacyWhatsAppHistory(chat)&&owner?.reference===record.reference&&owner.botId===record.botId;
}
/** The caller independently reads and validates a durable job acceptance.
 * Nothing here may invoke transport or manufacture a provider message ID. */
export function reconcileRelayHistory(chat:ChatConversation,record:RelayRecord,origin:WhatsAppOrigin,providerId:string,now:number){
 if(!same(chat,record,origin)||!record.state.pendingDispatch||!providerId)return null;
 if(acceptedTechnicalRelayState(record,chat,providerId,now))return chat;
 const id=technicalDispatchMessageId(record.state.pendingDispatch.requestId),rows=chat.messages.filter(m=>m.id===id),m=rows[0];
 if(rows.length!==1||!m||!["unknown","processing","dispatching"].includes(m.status||"")||m.providerMessageId&&m.providerMessageId!==providerId)return null;
 const normalized={...chat,messages:chat.messages.map(row=>row===m?{...row,status:"processing"}:row)};
 return finishTechnicalDispatch(normalized,record,{status:"accepted",messageId:providerId},now);
}
/** End ownership, do not automatically resume AI or clear a pending reply.
 * A separate operator action is required for subsequent conversations. */
export function releaseTechnicalOwner(chat:ChatConversation,record:RelayRecord,origin:WhatsAppOrigin,actor:string,now:number){
 if(!same(chat,record,origin)||record.state.pendingDispatch||record.state.draft||!actor||!Number.isFinite(now)||chat.assignee||chat.messages.length>=1500||chat.messages.some(m=>m.direction==="out"&&["technical-relay","local-assistant"].includes(m.actor||"")&&["processing","dispatching","unknown","duplicate"].includes(m.status||"")))return null;
 const at=new Date(now).toISOString(),next={...chat,botPaused:true,updatedAt:at,messages:[...chat.messages,{id:"technical-release:"+record.reference,direction:"event" as const,actor,text:"Ponte técnica encerrada pela gestão. Assistente permanece pausado até liberação expressa.",at}]};
 delete next.technicalRelayOwner;delete next.assistantHandoffAt;delete next.assistantEchoHold;
 return next;
}

/** Explicit administrative closure of an expired, non-retryable protocol.
 * The pending relay record and unknown message remain immutable as evidence.
 * No provider acceptance, delivery, success or new send is asserted. */
export function closeUncertainTechnicalOwner(chat:ChatConversation,record:RelayRecord,origin:WhatsAppOrigin,actor:string,reason:string,now:number){
 const p=record.state.pendingDispatch,text=typeof reason==="string"?reason.trim():"";
 if(!same(chat,record,origin)||!p||record.state.draft||!actor||!Number.isFinite(now)||!Number.isFinite(p.expiresAt)||p.expiresAt>now||!chat.botPaused||chat.assignee||chat.messages.length>=1500||text.length<10||text.length>240||/[\u0000-\u001f\u007f]/.test(text))return null;
 const id=technicalDispatchMessageId(p.requestId),rows=chat.messages.filter(m=>m.id===id),m=rows[0];
 if(rows.length!==1||m.direction!=="out"||m.actor!=="technical-relay"||m.text!==p.text||m.origin?.accountNumber!==origin.accountNumber||m.origin?.channel!==origin.channel||m.origin?.instance!==origin.instance||!["unknown","blocked-context","blocked-origin","blocked-optout","disconnected"].includes(m.status||"")||m.providerMessageId||m.deliveryStatus)return null;
 if(chat.messages.some(row=>row!==m&&row.direction==="out"&&["technical-relay","local-assistant"].includes(row.actor||"")&&["processing","dispatching","unknown","duplicate"].includes(row.status||"")))return null;
 const eventId="technical-release-uncertain:"+record.reference;
 if(chat.messages.some(row=>row.id===eventId))return null;
 const at=new Date(now).toISOString(),next={...chat,botPaused:true,updatedAt:at,messages:[...chat.messages,{id:eventId,direction:"event" as const,actor,text:"Ponte encerrada sem reenviar. Entrega não comprovada; histórico e protocolo preservados. IA pausada. Motivo: "+text,at}]};
 delete next.technicalRelayOwner;delete next.assistantHandoffAt;delete next.assistantEchoHold;
 return next;
}
