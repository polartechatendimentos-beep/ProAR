import { additionalWhatsAppChannels } from "./whatsapp-channel-identity";
import { readChat } from "./chatdesk-store";

/** Refusal is respected across numbers; a second account is not a way around it. */
export async function isWhatsAppContactBlocked(companyId:string,phone:string){
  const records=await Promise.all([readChat(companyId,phone),...additionalWhatsAppChannels.map(channel=>readChat(companyId,phone,channel))]);
  return records.some(chat=>chat?.optOut===true);
}

/** Promotional refusal or opt-out in any company account prevents marketing on all accounts. */
export async function isWhatsAppMarketingBlocked(companyId:string,phone:string){
 const records=await Promise.all([readChat(companyId,phone),...additionalWhatsAppChannels.map(channel=>readChat(companyId,phone,channel))]);
 return records.some(chat=>chat?.optOut===true||chat?.marketingConsent?.status==="revoked");
}
