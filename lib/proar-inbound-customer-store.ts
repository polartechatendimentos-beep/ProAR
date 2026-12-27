import {changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {attachInboundCustomerMatch,inboundMatchTarget,matchInboundCustomer,type InboundCustomerMatch} from "./proar-inbound-customer";
import type {ChatConversation} from "./chatdesk-local";
import type {WhatsAppOrigin} from "./whatsapp-account-origin";
import type {AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
/** Internal read-only ERP lookup after the inbound message is persisted.
 * No client record is created/edited and no customer data is sent. The
 * chat snapshot is merely a hint; all operational actions revalidate live. */
export async function refreshInboundCustomerMatch(companyId:string,phone:string,origin:WhatsAppOrigin,eventId:string,chat:ChatConversation|null,channel?:AdditionalWhatsAppChannel){
 if(!chat||!inboundMatchTarget(chat,companyId,phone,origin,eventId))return undefined;
 if(chat.inboundCustomerMatch?.sourceEventId===eventId&&chat.inboundCustomerMatch.status!=="unavailable"&&(chat.inboundCustomerMatch.status!=="found"||chat.inboundCustomerMatch.orders))return undefined;
 let storage:Awaited<ReturnType<typeof loadAutonomousState>>|undefined;
 let match:Pick<InboundCustomerMatch,"status"|"customerId"|"orders">={status:"unavailable"};
 try{storage=await loadAutonomousState(companyId);match=matchInboundCustomer(storage.state.customers,phone,storage.state.serviceOrders);}catch{/* Leave the inbound message available even when ERP lookup fails. */}
 const snapshot:InboundCustomerMatch={...match,companyId,phone,channel:origin.channel,accountNumber:origin.accountNumber!,instance:origin.instance,sourceEventId:eventId,checkedAt:new Date().toISOString()};
 try{await changeChat(companyId,phone,current=>attachInboundCustomerMatch(current,phone,snapshot),channel);}catch{console.warn("chatdesk: customer_match_not_saved");}
 return storage;
}
