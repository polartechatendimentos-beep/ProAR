import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {readTechnicalRelay,finalizeTechnicalRelayDispatch,type RelayRecord} from "./proar-technical-relay-store";
import {reserveTechnicalDispatch,finishTechnicalDispatch,technicalDispatchMessageId,type TechnicalDispatchOutcome} from "./proar-technical-dispatch-history";
import {requiredSecret} from "./security-env";
import {additionalChannel} from "./whatsapp-channel-identity";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {dispatchVerifiedEvolutionJob} from "./evolution-jobs";
import {processVerifiedTechnicalInbound} from "./proar-technical-command-store";
import {technicalCommandReference,type RelayEvent} from "./proar-technical-relay";
import {isTechnicalRecipient} from "./proar-technical-recipients";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
const liveSender=(company:string,origin:WhatsAppOrigin)=>resolveVerifiedSender(company,origin,lookup,verifiedWhatsAppOrigin);
const narrow=(status:string,id:unknown):TechnicalDispatchOutcome=>{
 if(status==="accepted"&&typeof id==="string"&&id)return {status,messageId:id};
 return {status:["blocked-context","blocked-origin","blocked-optout","disconnected","duplicate"].includes(status)?status as "blocked-context"|"blocked-origin"|"blocked-optout"|"disconnected"|"duplicate":"unknown"};
};
/** Default-off real binding. Reserve on the original chat before invoking
 * the provider; a previous reservation is never automatically retried. */
export async function deliverTechnicalPending(record:RelayRecord,origin:WhatsAppOrigin){
 if(process.env.PROAR_TECHNICAL_RELAY_ENABLED!=="true"||!record.state.pendingDispatch)return "blocked" as const;
 const {companyId,reference,state}=record,p=state.pendingDispatch,channel=origin.channel==="principal"?undefined:additionalChannel(origin.channel),secret=requiredSecret("PROAR_TENANT_MASTER_KEY");
 if(!p||!await liveSender(companyId,origin))return "blocked" as const;
 const [latest,settings]=await Promise.all([readTechnicalRelay(companyId,reference),chatSettings(companyId)]);
 if(!latest||latest.revision!==record.revision||latest.state.pendingDispatch?.requestId!==p.requestId)return "blocked" as const;
 const reserved=await changeChat(companyId,state.customerPhone,current=>{
  const claim=reserveTechnicalDispatch(current,latest,settings,origin,secret,Date.now());
  return claim.status==="reserved"?claim.chat:null;
 },channel);
 if(!reserved.changed||!reserved.chat)return "review" as const;
 const revision=reserved.chat.revision;
 let outcome:TechnicalDispatchOutcome={status:"unknown"};
 try{
  const sent=await dispatchVerifiedEvolutionJob(companyId,"technical-response:"+p.requestId,origin,state.customerPhone,p.text,async()=>{
   const [currentRecord,fresh]=await Promise.all([readTechnicalRelay(companyId,reference),chatSettings(companyId)]);
   if(!currentRecord||currentRecord.revision!==latest.revision||currentRecord.state.pendingDispatch?.requestId!==p.requestId||fresh.revision!==settings.revision||!await liveSender(companyId,origin))return false;
   const marked=await changeChat(companyId,state.customerPhone,current=>{
    if(!current||current.revision!==revision||reserveTechnicalDispatch(current,currentRecord,fresh,origin,secret,Date.now()).status!=="already_reserved")return null;
    const id=technicalDispatchMessageId(p.requestId),message=current.messages.find(m=>m.id===id);
    if(message?.status!=="processing")return null;
    return {...current,updatedAt:new Date().toISOString(),messages:current.messages.map(m=>m.id===id?{...m,status:"dispatching",dispatchAt:new Date().toISOString()}:m)};
   },channel);
   return marked.changed;
  });
  outcome=narrow(sent.status,"messageId" in sent?sent.messageId:undefined);
 }catch{/* Unknown outcome is deliberately preserved; no blind repeat. */}
 try{
  const saved=await changeChat(companyId,state.customerPhone,current=>finishTechnicalDispatch(current,latest,outcome,Date.now()),channel);
  if(outcome.status==="accepted"&&await finalizeTechnicalRelayDispatch(latest,saved.chat,outcome.messageId))return "accepted" as const;
 }catch{/* Provider acceptance alone is insufficient to clear the pending record. */}
 return "review" as const;
}
/** Invoked only from verified provider webhooks for explicitly registered
 * technical staff. Commands and replies use the same physical connection. */
export async function handleTechnicalInbound(event:RelayEvent){
 if(process.env.PROAR_TECHNICAL_RELAY_ENABLED!=="true"||!technicalCommandReference(event.text))return;
 const settings=await chatSettings(event.companyId);
 if(!isTechnicalRecipient(settings.profile,event.phone))return;
 const origin:WhatsAppOrigin={channel:event.origin.channel==="principal"?"principal":additionalChannel(event.origin.channel),instance:event.origin.instance,accountNumber:event.origin.accountNumber};
 if(!await liveSender(event.companyId,origin))return;
 const result=await processVerifiedTechnicalInbound(event);
 let text="reply" in result?result.reply:undefined;
 if(result.status==="pending_dispatch"&&result.reference){
  const current=await readTechnicalRelay(event.companyId,result.reference);
  if(current&&current.revision===result.revision&&current.state.ownerPhone===event.phone&&current.state.pendingDispatch?.confirmationEventId===event.id){
   const outcome=await deliverTechnicalPending(current,origin);
   text=outcome==="accepted"?"Resposta aceita pelo servidor do WhatsApp original. Confira o status de entrega na Central.":"Envio não confirmado. Confira o histórico na Central antes de repetir.";
  }else text="Envio pendente de conferência. Abra a Central.";
 }
 if(!text||result.status==="ignored")return;
 // The acknowledgment is to the same explicitly registered staff number.
 // Its own idempotency key prevents duplicated replies from webhook replay.
 await dispatchVerifiedEvolutionJob(event.companyId,"technical-ack:"+event.id,origin,event.phone,text,async()=>{
  const fresh=await chatSettings(event.companyId);
  return fresh.companyId===event.companyId&&isTechnicalRecipient(fresh.profile,event.phone)&&Boolean(await liveSender(event.companyId,origin));
 });
}
