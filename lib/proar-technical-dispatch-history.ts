import type {ChatConversation,ChatMessage,LocalChatSettings} from "./chatdesk-local.ts";
import type {RelayRecord} from "./proar-technical-relay-store";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {technicalChatOwnerKey} from "./proar-technical-chat-owner.ts";
import {technicalHandoffTargets} from "./proar-technical-recipients.ts";
const sameOrigin=(a:WhatsAppOrigin|undefined,b:RelayRecord["state"]["connection"])=>Boolean(a?.accountNumber&&a.channel===b.channel&&a.instance===b.instance&&a.accountNumber===b.accountNumber);
export const technicalDispatchMessageId=(requestId:string)=>"technical:"+requestId;
const validRequest=(id:string)=>/^[a-f0-9]{64}$/.test(id);
type Reservation={status:"reserved"|"already_reserved"|"blocked";chat:ChatConversation|null};
export type TechnicalDispatchOutcome={status:"accepted";messageId:string}|{status:"unknown"|"blocked-context"|"blocked-origin"|"blocked-optout"|"disconnected"|"duplicate"};
/** Pure CAS transformation for the ORIGINAL conversation. The caller must
 * reserve this row before accessing the provider and must not retry an
 * existing reservation. An interrupted attempt is reviewable, not lost. */
export function reserveTechnicalDispatch(chat:ChatConversation|null,record:RelayRecord,settings:LocalChatSettings,origin:WhatsAppOrigin,secret:string,now:number):Reservation{
 const blocked:Reservation={status:"blocked",chat};
 const p=record.state.pendingDispatch,c=record.state;
 if(!chat||!p||!c.ownerPhone||!secret||!Number.isFinite(now)||!validRequest(p.requestId)||p.expiresAt<=now||c.expiresAt<=now||settings.companyId!==record.companyId||chat.companyId!==record.companyId||chat.phone!==c.customerPhone||!sameOrigin(origin,c.connection)||(chat.channelId??"principal")!==c.connection.channel||chat.messages.length>=1500)return blocked;
 const owner=activeTechnicalChatOwner(chat,now);
 if(!owner||owner.reference!==record.reference||owner.botId!==record.botId||owner.ownerKey!==technicalChatOwnerKey(record.companyId,record.reference,c.ownerPhone,secret)||!technicalHandoffTargets(settings,chat,record.botId,origin).some(r=>r.phone===c.ownerPhone)||!c.processed.includes(p.confirmationEventId)||!c.processed.includes(p.sourceEventId))return blocked;
 const id=technicalDispatchMessageId(p.requestId),prior=chat.messages.find(m=>m.id===id);
 if(prior)return prior.direction==="out"&&prior.actor==="technical-relay"&&prior.text===p.text&&sameOrigin(prior.origin,c.connection)?{status:"already_reserved",chat}:blocked;
 const at=new Date(now).toISOString();
 const message:ChatMessage={id,direction:"out",actor:"technical-relay",text:p.text,at,status:"processing",origin};
 return {status:"reserved",chat:{...chat,updatedAt:at,messages:[...chat.messages,message]}};
}
/** Complete the original history with the provider's observed result, including
 * a receipt that arrived before the job finished. Acceptance is not delivery.
 * Unknown results remain visible to staff, never auto-retried. */
export function finishTechnicalDispatch(chat:ChatConversation|null,record:RelayRecord,outcome:TechnicalDispatchOutcome,now:number):ChatConversation|null{
 const p=record.state.pendingDispatch,c=record.state;
 if(!chat||!p||chat.companyId!==record.companyId||chat.phone!==c.customerPhone||(chat.channelId??"principal")!==c.connection.channel||!validRequest(p.requestId)||!Number.isFinite(now))return null;
 const id=technicalDispatchMessageId(p.requestId),prior=chat.messages.find(m=>m.id===id);
 if(!prior||prior.direction!=="out"||prior.actor!=="technical-relay"||prior.text!==p.text||!sameOrigin(prior.origin,c.connection))return null;
 if(prior.status!=="processing"&&prior.status!=="dispatching")return null;
 if(outcome.status==="accepted"){
  if(typeof outcome.messageId!=="string"||!outcome.messageId.trim())return null;
  const duplicates=chat.messages.filter(m=>m.id!==id&&(m.id===outcome.messageId||m.providerMessageId===outcome.messageId));
  if(duplicates.some(m=>m.direction!=="out"||m.text!==prior.text||!sameOrigin(m.origin,c.connection)))return null;
  const echo=duplicates[0],merged:ChatMessage={...prior,status:"accepted",providerMessageId:outcome.messageId,...(echo?.deliveryStatus?{deliveryStatus:echo.deliveryStatus}:{})};
  return {...chat,updatedAt:new Date(now).toISOString(),messages:chat.messages.filter(m=>m.id===id||!duplicates.includes(m)).map(m=>m.id===id?merged:m)};
 }
 const status=outcome.status==="duplicate"?"unknown":outcome.status;
 return {...chat,updatedAt:new Date(now).toISOString(),messages:chat.messages.map(m=>m.id===id?{...m,status}:m)};
}

/** Only an accepted and exactly persisted history row can clear the pending
 * dispatch. Never clear an unknown/blocked result or permit implicit retry. */
export function acceptedTechnicalRelayState(record:RelayRecord,chat:ChatConversation|null,providerMessageId:string,now:number):RelayRecord["state"]|null{
 const c=record.state,p=c.pendingDispatch;
 if(!p||!chat||chat.companyId!==record.companyId||chat.phone!==c.customerPhone||(chat.channelId??"principal")!==c.connection.channel||!providerMessageId||!Number.isFinite(now))return null;
 const matches=chat.messages.filter(m=>m.id===technicalDispatchMessageId(p.requestId));
 if(matches.length!==1)return null;
 const m=matches[0];
 if(m.status!=="accepted"||m.providerMessageId!==providerMessageId||m.direction!=="out"||m.actor!=="technical-relay"||m.text!==p.text||m.origin?.accountNumber!==c.connection.accountNumber||m.origin?.instance!==c.connection.instance||m.origin?.channel!==c.connection.channel)return null;
 const state={...c,lastDispatch:{requestId:p.requestId,providerMessageId,acceptedAt:now}};
 delete state.pendingDispatch;
 return state;
}
