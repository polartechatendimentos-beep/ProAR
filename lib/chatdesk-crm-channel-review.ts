import {crmItemsForChat,canWriteCrmChat,type CrmCapabilities} from "./chatdesk-crm.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {canReadChat,type ChatActor,type ChatConversation} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";

/** Scoped review of verified additional numbers. Actions are offered only
 * for the exact conversation and an authorized collaborator. */
export function additionalCrmReview(state:ActionState,items:ChatConversation[],companyId:string,actor:ChatActor,origin:WhatsAppOrigin,now=new Date(),caps:CrmCapabilities={draft:false,source:false,convert:false}){
 const rows=[] as Array<{key:string;phone:string;customerName:string;service:string;stage:string;source?:string;acquisitionSource?:string;canSource?:boolean;value?:number;budgetId?:string;orderId?:string;optOut:boolean;actionKey?:string;chatRevision?:number;canDraft?:boolean;canConvert?:boolean;nextAction?:string;staffQuoteReview?:{dueAt:string;review:"link-and-consent"}}>;
 let reviewCount=0;
 if(origin.channel==="principal"||!origin.accountNumber)return {items:rows,reviewCount};
 const seen=new Set<string>();
 for(const chat of items){
  if(chat.companyId!==companyId||chat.channelId!==origin.channel||!canReadChat(actor,chat)||!/^[1-9]\d{9,14}$/.test(chat.phone))continue;
  if(!crmConversationOrigin(chat,origin)){reviewCount++;continue;}
  if(seen.has(chat.phone)){reviewCount++;continue;}seen.add(chat.phone);
  // Legacy quotes with no channel evidence must not appear under another number.
  const allowed=canWriteCrmChat(actor,chat);
  for(const item of crmItemsForChat(state,chat,{draft:allowed&&caps.draft,convert:allowed&&caps.convert,source:false,originVerified:true},now)){
   rows.push({key:origin.channel+":"+item.key,phone:item.phone,customerName:item.customerName,service:item.service,stage:item.evidenceStage||item.stage,source:item.source,acquisitionSource:item.acquisitionSource,value:item.value,budgetId:item.budgetId,orderId:item.orderId,optOut:chat.optOut===true,...(item.nextAction?{nextAction:item.nextAction}:{}),...(item.staffQuoteReview?{staffQuoteReview:item.staffQuoteReview}:{}),...((item.canDraft||item.canConvert||allowed&&caps.source)&&Number.isSafeInteger(chat.revision)?{actionKey:item.key,chatRevision:chat.revision,canDraft:item.canDraft===true,canConvert:item.canConvert===true,...(allowed&&caps.source?{canSource:true}:{})}:{})});
  }
 }
 return {items:rows,reviewCount};
}
