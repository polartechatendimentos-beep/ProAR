import type {ChatConversation} from "./chatdesk-local";
import type {AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
export type InboxWhatsAppChannel="principal"|AdditionalWhatsAppChannel;
export type MultiWhatsAppRow={channel:InboxWhatsAppChannel;chat:ChatConversation};
export function multiWhatsAppKey(row:MultiWhatsAppRow){
  return row.channel+":"+row.chat.phone;
}
export function mergeWhatsAppRows(pages:{channel:InboxWhatsAppChannel;items:ChatConversation[]}[]){
  const rows=new Map<string,MultiWhatsAppRow>();
  for(const page of pages)for(const chat of page.items){
    if(page.channel==="principal"?chat.channelId!==undefined:chat.channelId!==page.channel)continue;
    const row={channel:page.channel,chat};
    const key=multiWhatsAppKey(row),prior=rows.get(key);
    if(!prior||Date.parse(chat.updatedAt)>=Date.parse(prior.chat.updatedAt))rows.set(key,row);
  }
  return [...rows.values()].sort((a,b)=>(Date.parse(b.chat.updatedAt)||0)-(Date.parse(a.chat.updatedAt)||0)||multiWhatsAppKey(a).localeCompare(multiWhatsAppKey(b)));
}
