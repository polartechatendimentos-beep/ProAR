import type {ChatConversation} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {actionPhone,type ActionRow} from "./chatdesk-actions.ts";
export type InboundCustomerMatchStatus="found"|"not_found"|"ambiguous"|"inactive"|"unavailable"|"invalid_phone";
export type InboundCustomerMatch={status:InboundCustomerMatchStatus;customerId?:string;companyId:string;phone:string;channel:string;accountNumber:string;instance:string;sourceEventId:string;checkedAt:string};
const safePhone=(value:unknown)=>{try{return actionPhone(value);}catch{return "";}};
export function matchInboundCustomer(customers:readonly ActionRow[],phone:string):{status:InboundCustomerMatchStatus;customerId?:string}{
 const number=safePhone(phone);if(!number)return {status:"invalid_phone"};
 const matches=customers.filter(row=>[row.phone,row.whatsapp].some(value=>safePhone(value)===number));
 if(!matches.length)return {status:"not_found"};
 if(matches.length!==1)return {status:"ambiguous"};
 const row=matches[0],id=typeof row.id==="string"?row.id.trim():"";
 if(!id||customers.filter(r=>r.id===row.id).length!==1)return {status:"ambiguous"};
 if(!/^ativ[oa]$/i.test(String(row.status??"").trim()))return {status:"inactive"};
 return {status:"found",customerId:id};
}
/** Bind the internal result to the latest genuine inbound turn. Never infer
 * identity from profile name, mixed channel history or an unverified number. */
export function inboundMatchTarget(chat:ChatConversation|null,companyId:string,phone:string,origin:WhatsAppOrigin,eventId:string){
 if(!chat||chat.companyId!==companyId||chat.phone!==phone||(chat.channelId??"principal")!==origin.channel||!origin.accountNumber||!origin.instance)return false;
 const last=chat.messages.findLast(m=>m.direction==="in");
 if(last?.id!==eventId||last.hiddenLocally||last.editedAt||!Number.isFinite(Date.parse(last.at))||chat.messages.some(m=>m.direction==="in"&&Date.parse(m.at)>Date.parse(last.at)))return false;
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out");
 return turns.every(m=>m.origin?.accountNumber===origin.accountNumber&&m.origin?.channel===origin.channel&&m.origin?.instance===origin.instance);
}
export function attachInboundCustomerMatch(chat:ChatConversation|null,phone:string,snapshot:InboundCustomerMatch):ChatConversation|null{
 const origin={channel:snapshot.channel as WhatsAppOrigin["channel"],instance:snapshot.instance,accountNumber:snapshot.accountNumber};
 if(!chat||snapshot.phone!==phone||!inboundMatchTarget(chat,snapshot.companyId,phone,origin,snapshot.sourceEventId))return null;
 if(chat.inboundCustomerMatch?.sourceEventId===snapshot.sourceEventId&&Date.parse(chat.inboundCustomerMatch.checkedAt)>Date.parse(snapshot.checkedAt))return null;
 return {...chat,inboundCustomerMatch:snapshot};
}
/** Staff-facing status; old checks and unrelated connections are not current. */
export function customerMatchForChat(chat:ChatConversation,companyId:string,channel:string,accountNumber?:string){
 const match=chat.inboundCustomerMatch;
 if(!match||!accountNumber||match.companyId!==companyId||match.phone!==chat.phone||match.channel!==channel||match.accountNumber!==accountNumber)return null;
 return inboundMatchTarget(chat,companyId,chat.phone,{channel:channel as WhatsAppOrigin["channel"],accountNumber,instance:match.instance},match.sourceEventId)?match:null;
}
