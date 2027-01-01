import {chatQueuePriority,comparePinnedChats,type ChatConversation} from "./chatdesk-local.ts";
import {followUpStatus} from "./chatdesk-followup-operational.ts";
import {isChatAttended} from "./chatdesk-next-action.ts";
import type {InboxWhatsAppChannel,MultiWhatsAppRow} from "./whatsapp-multi-inbox.ts";

export const unifiedInitialPages=2;
export const unifiedMaxPages=6;
type Page={companyId:string;channel:InboxWhatsAppChannel;items:ChatConversation[];hasMore:boolean;nextOffset:number};
export type UnifiedSnapshot={channel:InboxWhatsAppChannel;items:ChatConversation[];hasMore:boolean;failed:boolean;unstable:boolean;pages:number};
/** Each scan restarts at offset 0 and remains isolated per company and physical
 * channel. An empty authorized page may still have more storage rows. */
export async function scanUnifiedChannel(read:(offset:number)=>Promise<unknown>,companyId:string,channel:InboxWhatsAppChannel,limit=unifiedInitialPages):Promise<UnifiedSnapshot>{
 const rows=new Map<string,ChatConversation>();
 let offset=0,hasMore=false,failed=false,unstable=false,pages=0;
 for(let i=0;i<Math.max(1,Math.min(unifiedMaxPages,Number.isSafeInteger(limit)?limit:1));i++){
  try{
   const page=await read(offset) as Page;
   if(!page||page.companyId!==companyId||page.channel!==channel||!Array.isArray(page.items)||typeof page.hasMore!=="boolean"||!Number.isSafeInteger(page.nextOffset)||page.nextOffset<offset)throw Error("Página inválida");
   for(const chat of page.items){
    if(!chat||chat.companyId!==companyId||(channel==="principal"?chat.channelId!==undefined:chat.channelId!==channel)||!/^[1-9]\d{9,14}$/.test(chat.phone)||!Array.isArray(chat.messages)){unstable=true;continue;}
    const previous=rows.get(chat.phone);
    if(previous)unstable=true;
    if(!previous||chat.revision>previous.revision||chat.revision===previous.revision&&Date.parse(chat.updatedAt)>=Date.parse(previous.updatedAt))rows.set(chat.phone,chat);
   }
   pages++;hasMore=page.hasMore;
   if(!hasMore)break;
   if(page.nextOffset<=offset||page.nextOffset>100000){unstable=true;break;}
   offset=page.nextOffset;
  }catch{failed=true;break;}
 }
 return {channel,items:[...rows.values()],hasMore,failed,unstable,pages};
}
export function unifiedWaitingMinutes(chat:ChatConversation,now:number){
 const priority=chatQueuePriority(chat,now),start=Date.parse(chat.queueActivity?.unansweredSince||"");
 return priority.waiting&&Number.isFinite(start)&&start<=now?Math.floor((now-start)/60000):priority.waitingMinutes;
}
function urgency(chat:ChatConversation,now:number){
 if(chat.optOut||isChatAttended(chat)||chat.stage==="Concluído")return 5;
 const priority=chatQueuePriority(chat,now);
 if(priority.urgent)return 0;
 if(followUpStatus(chat,now)==="overdue")return 1;
 if(priority.band===1)return 2;
 if(priority.waiting)return 3;
 return 4;
}
export function validUnifiedSnapshot(value:unknown,companyId:string,channel:InboxWhatsAppChannel,depth:number):value is UnifiedSnapshot{
 const data=value as UnifiedSnapshot&{companyId:string};
 return Boolean(data&&data.companyId===companyId&&data.channel===channel&&Number.isSafeInteger(data.pages)&&data.pages>=0&&data.pages<=depth&&(data.pages>0||data.failed===true)&&typeof data.failed==="boolean"&&typeof data.unstable==="boolean"&&typeof data.hasMore==="boolean"&&Array.isArray(data.items)&&data.items.length<=50*depth&&data.items.every(chat=>chat&&chat.companyId===companyId&&(channel==="principal"?chat.channelId===undefined:chat.channelId===channel)&&/^[1-9]\d{9,14}$/.test(chat.phone)&&Array.isArray(chat.messages)));
}
export function compareUnifiedPriority(a:MultiWhatsAppRow,b:MultiWhatsAppRow,now:number){
 return urgency(a.chat,now)-urgency(b.chat,now)||unifiedWaitingMinutes(b.chat,now)-unifiedWaitingMinutes(a.chat,now)||comparePinnedChats(a.chat,b.chat)||(Date.parse(b.chat.updatedAt)||0)-(Date.parse(a.chat.updatedAt)||0)||(a.channel+":"+a.chat.phone).localeCompare(b.channel+":"+b.chat.phone);
}
