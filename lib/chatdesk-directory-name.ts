import type {ChatConversation} from "./chatdesk-local.ts";
import type {ActionRow} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";

/** Read-side label only, not proof of identity or permission to attach an OS. */
export function directoryNameForChat(chat:Pick<ChatConversation,"companyId"|"phone">,companyId:string,customers:readonly ActionRow[]):string|undefined{
 if(chat.companyId!==companyId||!/^55\d{10,11}$/.test(chat.phone))return undefined;
 const match=matchInboundCustomer(customers,chat.phone);
 if(match.status!=="found"||!match.customerId)return undefined;
 const row=customers.find(customer=>customer.id===match.customerId);
 const name=typeof row?.name==="string"?row.name.trim():"";
 return name&&name.length<=180?name:undefined;
}
export function displayChatContactName(chat:Pick<ChatConversation,"name"|"phone"|"directoryCustomerName">){
 return chat.directoryCustomerName||chat.name||chat.phone||"Contato sem nome";
}
export function withoutDirectoryName(chat:ChatConversation):ChatConversation{
 const {directoryCustomerName: _directoryCustomerName,...rest}=chat;
 return rest;
}
/** Empty results and permission failures fall back to the WhatsApp profile name. */
export function enrichDirectoryNames(chats:readonly ChatConversation[],companyId:string,customers:readonly ActionRow[]):ChatConversation[]{
 return chats.map(chat=>{
  const clean=withoutDirectoryName(chat),name=directoryNameForChat(clean,companyId,customers);
  return name?{...clean,directoryCustomerName:name}:clean;
 });
}
