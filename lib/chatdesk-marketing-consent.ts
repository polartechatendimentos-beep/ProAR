import {createHash} from "node:crypto";
import {localTriage,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";
import type {BroadcastConsent} from "./chatdesk-broadcast-draft";
export const CONSENT_PHRASE="Aceito receber ofertas e promoções pelo WhatsApp";
export type MarketingConsentEvent=BroadcastConsent&{actor:string;source:"customer_message"|"manual_revocation"|"customer_optout";sourceMessageId?:string;sourceMessageAt?:string};
export class MarketingConsentError extends Error{
 readonly status:number;
 constructor(message:string,status=400){super(message);this.status=status;}
}
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ").replace(/[.!]+$/,"");
const evidenceId=(company:string,phone:string,id:string)=>"chat:"+createHash("sha256").update(JSON.stringify([company,phone,id])).digest("hex");
const validTime=(v:unknown,now:number):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now;
export function isMarketingRefusal(text:string){
 return /\b(?:nao (?:aceito|autorizo|quero|desejo) (?:mais )?receber|pare de enviar|cancelar (?:as )?promocoes)\b/.test(normalize(text))&&/\b(?:ofertas|promocoes|marketing|publicidade)\b/.test(normalize(text));
}
export function marketingConsentCandidates(chat:ChatConversation,now:number){
 if(chat.optOut!==false)return [];
 let barrier=chat.marketingConsent?.status==="revoked"?Date.parse(chat.marketingConsent.recordedAt):-Infinity;
 if(chat.marketingConsent?.status==="revoked"&&!Number.isFinite(barrier))return [];
 for(const m of chat.messages)if(m.direction==="in"&&typeof m.text==="string"&&(localTriage(m.text).optOut||isMarketingRefusal(m.text))){if(!validTime(m.at,now))return [];barrier=Math.max(barrier,Date.parse(m.at));}
 return chat.messages.filter(m=>m.direction==="in"&&!m.mediaKind&&typeof m.id==="string"&&m.id.length>0&&m.id.length<=300&&typeof m.text==="string"&&normalize(m.text)===normalize(CONSENT_PHRASE)&&validTime(m.at,now)&&Date.parse(m.at)>barrier)
 .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,20).map(m=>({id:m.id,at:m.at,text:m.text}));
}
function record(chat:ChatConversation,event:MarketingConsentEvent):ChatConversation{
 return {...chat,marketingConsent:{channel:event.channel,purpose:event.purpose,status:event.status,recordedAt:event.recordedAt,evidenceId:event.evidenceId},marketingConsentHistory:[...(chat.marketingConsentHistory||[]).slice(-99),event]};
}
export function grantMarketingConsent(chat:ChatConversation,messageId:string,actor:string,at:string){
 const m=marketingConsentCandidates(chat,Date.parse(at)).find(m=>m.id===messageId);
 if(!m)throw new MarketingConsentError("Não há autorização explícita elegível nesta conversa.",409);
 const id=evidenceId(chat.companyId,chat.phone,m.id);
 if(chat.marketingConsent?.status==="granted"&&chat.marketingConsent.evidenceId===id)return null;
 if(chat.marketingConsent?.status==="granted"&&Date.parse(m.at)<=Date.parse(chat.marketingConsent.recordedAt))throw new MarketingConsentError("Já existe autorização mais recente.",409);
 return record(chat,{channel:"whatsapp",purpose:"marketing",status:"granted",recordedAt:at,evidenceId:id,actor,source:"customer_message",sourceMessageId:m.id,sourceMessageAt:m.at});
}
export function revokeMarketingConsent(chat:ChatConversation,actor:string,at:string,source:"manual_revocation"|"customer_optout",message?:Pick<ChatMessage,"id"|"at">){
 // Use processing time to invalidate older evidence even on a delayed provider delivery.
 const prior=chat.marketingConsent;
 if(prior?.status==="revoked"&&source==="manual_revocation")return null;
 return record(chat,{channel:"whatsapp",purpose:"marketing",status:"revoked",recordedAt:at,evidenceId:evidenceId(chat.companyId,chat.phone,message?.id??("revocation:"+at)),actor,source,...(message?{sourceMessageId:message.id,sourceMessageAt:message.at}:{})});
}
export function marketingConsentView(chat:ChatConversation,now:number){
 return {revision:chat.revision,optOut:chat.optOut,consent:chat.marketingConsent??null,history:(chat.marketingConsentHistory||[]).slice(-20).reverse(),candidates:marketingConsentCandidates(chat,now)};
}
