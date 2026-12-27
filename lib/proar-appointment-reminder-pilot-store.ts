import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {crmConversationOrigin} from "./proar-crm-evidence";
import {planAppointmentReminder,reserveAppointmentReminder,appointmentReminderStillAllowed,finishAppointmentReminder} from "./proar-appointment-reminder-pilot";
import {authorizeAutomaticDelivery} from "./chatdesk-automatic-hold";
import {dispatchVerifiedEvolutionJob,evolutionJobId,reserveLegacyEvolutionSource} from "./evolution-jobs";
import {resolveVerifiedSender,verifiedSenderSource} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import type {LocalChatSettings} from "./chatdesk-local";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
export async function runAppointmentReminderPilot(companyId:string,settings:LocalChatSettings,attempted:Set<string>,deadline:number){
 const phone=settings.botTestPhone;if(process.env.PROAR_APPOINTMENT_REMINDER_PILOT_ENABLED!=="true"||!phone||settings.companyId!==companyId||!settings.autonomous?.appointmentReminderPilotEnabled||Date.now()>deadline-18000||await isWhatsAppContactBlocked(companyId,phone))return null;
 const {state}=await loadAutonomousState(companyId),chats=await Promise.all(([undefined,"2","3","4"] as const).map(async channel=>({channel,chat:await readChat(companyId,phone,channel)})));
 const plans=chats.flatMap(({channel,chat})=>{const origin=chat&&crmConversationOrigin(chat);if(!chat||!origin)return [];const p=planAppointmentReminder(state,settings,chat,origin);return p?[{channel,chat,origin,p}]:[];});
 if(plans.length!==1)return null;const {channel,chat,origin,p}=plans[0];
 if(chats.filter(c=>c.chat?.orderId===p.orderId).length!==1||attempted.has(evolutionJobId(companyId,p.sourceId)))return null;
 for(const c of chats){const o=c.chat&&crmConversationOrigin(c.chat);if(o&&attempted.has(evolutionJobId(companyId,verifiedSenderSource(p.sourceId,o))))return null;}
 const profile=channel?await readChannelProfile(companyId,channel):null;
 if(channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||!profile?.assistantPilot||profile.assistantPilot.instance!==origin.instance||profile.assistantPilot.accountNumber!==origin.accountNumber||Date.parse(p.sourceAt)<=Date.parse(profile.assistantPilot.activatedAt)))return null;
 if(!await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin)||Date.now()>deadline-12000)return null;
 // The same unscoped source is also used by the existing manual confirmation.
 // Claim it before transport, so manual and any physical account cannot race.
 if(!await reserveLegacyEvolutionSource(companyId,p.sourceId,verifiedSenderSource(p.sourceId,origin),phone))return null;
 const reserved=await changeChat(companyId,phone,c=>c&&c.revision===chat.revision?reserveAppointmentReminder(c,p):null,channel);if(!reserved.changed||!reserved.chat)return null;
 let status="unknown",providerId:string|undefined;
 try{
  const sent=await dispatchVerifiedEvolutionJob(companyId,p.sourceId,origin,phone,p.text,async()=>{
   if(process.env.PROAR_APPOINTMENT_REMINDER_PILOT_ENABLED!=="true"||Date.now()>deadline||await isWhatsAppContactBlocked(companyId,phone))return false;
   const [current,latest,live]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId),channel?readChannelProfile(companyId,channel):Promise.resolve(null)]);
   if(current.revision!==settings.revision||latest.state._revision!==state._revision||channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||live?.revision!==profile?.revision))return false;
   return (await changeChat(companyId,phone,c=>c&&c.revision===reserved.chat!.revision&&appointmentReminderStillAllowed(latest.state,current,c,p)?authorizeAutomaticDelivery(c,p.id):null,channel)).changed;
  });
  status=sent.status==="duplicate"?"unknown":sent.status;if(status==="accepted"&&"messageId" in sent&&typeof sent.messageId==="string")providerId=sent.messageId;else if(status==="accepted")status="unknown";
 }catch{/* No resend on ambiguous transport. */}
 await changeChat(companyId,phone,c=>c?finishAppointmentReminder(c,p,status,providerId):null,channel);
 return status;
}
