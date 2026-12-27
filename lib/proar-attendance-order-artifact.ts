import type {ActionState} from "./chatdesk-actions.ts";
import type {ChatConversation} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {inboundMatchTarget,matchInboundCustomer} from "./proar-inbound-customer.ts";
import {fieldOrderReceipt,type ReceiptCompany} from "./mobile-order-records.ts";
/** Only a current saved completed order belonging to the exact customer of
 * the verified incoming conversation is eligible. No customer/OS guessing. */
export function authorizedOrderReceipt(state:ActionState,companyId:string,chat:ChatConversation,origin:WhatsAppOrigin,eventId:string,orderId:string,company:ReceiptCompany|undefined,now=Date.now()){
 if(chat.optOut||chat.stage==="Concluído"||!inboundMatchTarget(chat,companyId,chat.phone,origin,eventId)||! /^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(orderId)||!Number.isFinite(now))return null;
 const match=matchInboundCustomer(state.customers,chat.phone),orders=state.serviceOrders.filter(o=>o.id===orderId),order=orders[0];
 const status=String(order?.status??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
 if(match.status!=="found"||orders.length!==1||!order||order.customerId!==match.customerId||! /^(concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(status)||typeof order.checkOutAt!=="string"||!Number.isFinite(Date.parse(order.checkOutAt))||Date.parse(order.checkOutAt)>now)return null;
 return fieldOrderReceipt(order,company);
}
