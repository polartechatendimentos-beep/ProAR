import type {ChatConversation,LocalChatSettings} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import type {RelayRecord} from "./proar-technical-relay-store";
import {createHmac} from "node:crypto";
import {technicalHandoffTargets} from "./proar-technical-recipients.ts";
export type TechnicalChatOwner={reference:string;ownerKey:string;name:string;botId:string;claimedAt:number;expiresAt:number};
export function activeTechnicalChatOwner(chat:Pick<ChatConversation,"technicalRelayOwner"|"botPaused"|"stage"|"optOut"|"assistantHandoffAt"|"assignee">,now:number){
 const owner=chat.technicalRelayOwner;
 return owner&&Number.isFinite(now)&&Number.isFinite(owner.expiresAt)&&owner.expiresAt>now&&chat.botPaused&&!chat.optOut&&chat.stage!=="Concluído"&&!chat.assignee&&chat.assistantHandoffAt?owner:null;
}
export function technicalChatOwnerKey(companyId:string,reference:string,phone:string,secret:string){
 if(!secret)throw Error("Chave de protocolo indisponível.");
 return createHmac("sha256",secret).update(JSON.stringify([companyId,reference,phone])).digest("hex");
}
/** Pure transformation for the original conversation's CAS transaction.
 * First ownership is recorded on the same row as Central assignment, not
 * by inserting a fake employee username or assigning an unrelated chat. */
export function claimTechnicalChat(chat:ChatConversation|null,settings:LocalChatSettings,record:RelayRecord,origin:WhatsAppOrigin,staffPhone:string,secret:string,now:number):ChatConversation|null{
 if(!chat||chat.companyId!==record.companyId||settings.companyId!==record.companyId||chat.phone!==record.state.customerPhone||record.state.companyId!==record.companyId||record.state.reference!==record.reference||record.state.connection.channel!==origin.channel||record.state.connection.instance!==origin.instance||record.state.connection.accountNumber!==origin.accountNumber||record.state.expiresAt<=now||record.state.ownerPhone&&record.state.ownerPhone!==staffPhone||!record.state.recipientPhones.includes(staffPhone)||!Number.isFinite(now))return null;
 const staff=technicalHandoffTargets(settings,chat,record.botId,origin).find(r=>r.phone===staffPhone);
 if(!staff)return null;
 const ownerKey=technicalChatOwnerKey(record.companyId,record.reference,staffPhone,secret),current=activeTechnicalChatOwner(chat,now);
 if(current)return current.reference===record.reference&&current.ownerKey===ownerKey&&current.botId===record.botId?chat:null;
 // Never steal a newer handoff or silently extend an expired protocol.
 if(chat.technicalRelayOwner?.reference===record.reference)return null;
 return {...chat,technicalRelayOwner:{reference:record.reference,ownerKey,name:staff.name,botId:record.botId,claimedAt:now,expiresAt:record.state.expiresAt},updatedAt:new Date(now).toISOString()};
}
export function centralTechnicalActionBlocked(chat:ChatConversation,action:string,now:number){
 return Boolean(activeTechnicalChatOwner(chat,now)&&["claim","assign","transfer","stage","bot","send","markAnswered","consent"].includes(action));
}
