import {crmItemsForChat} from "./chatdesk-crm.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {canReadChat,type ChatActor,type ChatConversation} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";

/** Existing write commands are intentionally principal-only. The other numbers
 * can be reviewed without guessing legacy quote provenance or combining accounts. */
export function additionalCrmReview(state:ActionState,items:ChatConversation[],companyId:string,actor:ChatActor,origin:WhatsAppOrigin,now=new Date()){
 const rows=[] as Array<{key:string;phone:string;customerName:string;service:string;stage:string;source?:string;value?:number;budgetId?:string;orderId?:string;optOut:boolean}>;
 let reviewCount=0;
 if(origin.channel==="principal"||!origin.accountNumber)return {items:rows,reviewCount};
 const seen=new Set<string>();
 const scoped={...state,moduleRecords:{...state.moduleRecords,"Orçamentos":(state.moduleRecords["Orçamentos"]||[]).filter(quote=>quote.crmOriginChannel===origin.channel&&quote.crmOriginAccount===origin.accountNumber&&quote.crmOriginInstance===origin.instance)}};
 for(const chat of items){
  if(chat.companyId!==companyId||chat.channelId!==origin.channel||!canReadChat(actor,chat)||!/^[1-9]\d{9,14}$/.test(chat.phone))continue;
  if(!crmConversationOrigin(chat,origin)){reviewCount++;continue;}
  if(seen.has(chat.phone)){reviewCount++;continue;}seen.add(chat.phone);
  // Legacy quotes with no channel evidence must not appear under another number.
  for(const item of crmItemsForChat(scoped,chat,{draft:false,convert:false,source:false,originVerified:true},now)){
   rows.push({key:origin.channel+":"+item.key,phone:item.phone,customerName:item.customerName,service:item.service,stage:item.evidenceStage||item.stage,source:item.source,value:item.value,budgetId:item.budgetId,orderId:item.orderId,optOut:chat.optOut===true});
  }
 }
 return {items:rows,reviewCount};
}
