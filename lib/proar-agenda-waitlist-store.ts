import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {checkAgendaWaitlist,recordAgendaWaitlistCheck,planWaitlistOffer,reserveWaitlistOffer,waitlistOfferStillAllowed,finishWaitlistOffer} from "./proar-agenda-waitlist";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import {dispatchVerifiedEvolutionJob} from "./evolution-jobs";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
/** One bounded test contact per company, all its physical inboxes. Runs
 * under the existing CRM cron; only internal evidence is persisted. */
export async function reviewCompanyWaitlist(companyId:string,now=new Date(),deadline=Date.now()+30000){
 if(process.env.PROAR_WAITLIST_REVIEW_ENABLED!=="true")return 0;
 const settings=await chatSettings(companyId),phone=settings.botTestPhone;
 if(settings.companyId!==companyId||!phone||!settings.autonomous?.enabled||!settings.autonomous.bookingEnabled||!settings.autonomous.waitlistEnabled||!settings.botEnabled||await isWhatsAppContactBlocked(companyId,phone))return 0;
 let changed=0;
 for(const channel of [undefined,"2","3","4"] as const){
  if(Date.now()>deadline-18000)break;
  const c=await readChat(companyId,phone,channel),w=c?.followUpTask?.agendaWaitlist;
  if(!c||!w||c.followUpTask?.waitlistOfferId||c.followUpTask?.status!=="Pendente"||w.origin.channel!==(channel??"principal"))continue;
  const origin=w.origin;
  const pilotProfile=channel?await readChannelProfile(companyId,channel):null;
  if(channel){const pilot=pilotProfile?.assistantPilot;if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||!pilot||pilot.accountNumber!==origin.accountNumber||pilot.instance!==origin.instance||Date.parse(c.messages.find(m=>m.id===w.sourceEventId)?.at||"")<=Date.parse(pilot.activatedAt))continue;}
  if(!await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin))continue;
  const {state}=await loadAutonomousState(companyId),result=checkAgendaWaitlist(state,settings,c,origin,now);
  if(!result)continue;
  const [fresh,latest]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId)]);
  if(Date.now()>deadline||fresh.revision!==settings.revision||latest.state._revision!==state._revision||process.env.PROAR_WAITLIST_REVIEW_ENABLED!=="true"||await isWhatsAppContactBlocked(companyId,phone))continue;
  const offer=process.env.PROAR_WAITLIST_NOTIFY_ENABLED==="true"&&Date.now()<deadline-25000?planWaitlistOffer(state,settings,c,origin,new Date()):null;
  if(offer){
   const reserved=await changeChat(companyId,phone,current=>current&&current.revision===c.revision&&current.followUpTask?.id===c.followUpTask?.id?reserveWaitlistOffer(current,offer,origin):null,channel);
   if(!reserved.changed||!reserved.chat)continue;
   changed++;
   let outcome:"accepted"|"unknown"|"blocked"="unknown",providerId:string|undefined;
   try{
    const sent=await dispatchVerifiedEvolutionJob(companyId,offer.offer.replyMessageId!,origin,phone,offer.text,async()=>{
     if(process.env.PROAR_WAITLIST_NOTIFY_ENABLED!=="true"||process.env.PROAR_WAITLIST_REVIEW_ENABLED!=="true"||Date.now()>deadline)return false;
     const [currentConfig,currentState,currentProfile]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId),channel?readChannelProfile(companyId,channel):Promise.resolve(null)]);
     if(currentConfig.revision!==settings.revision||currentState.state._revision!==state._revision||channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||currentProfile?.revision!==pilotProfile?.revision)||await isWhatsAppContactBlocked(companyId,phone))return false;
     const marked=await changeChat(companyId,phone,current=>current&&current.revision===reserved.chat!.revision&&waitlistOfferStillAllowed(currentState.state,currentConfig,current,offer,origin)?{...current,messages:current.messages.map(m=>m.id===offer.offer.replyMessageId?{...m,status:"dispatching",dispatchAt:new Date().toISOString()}:m)}:null,channel);
     return marked.changed;
    });
    if(sent.status==="accepted"&&"messageId" in sent&&typeof sent.messageId==="string"){outcome="accepted";providerId=sent.messageId;}else if(["blocked-origin","blocked-optout","blocked-context","disconnected"].includes(sent.status))outcome="blocked";
   }catch{/* Keep the reservation and unknown outcome; no automatic retry. */}
   await changeChat(companyId,phone,current=>current?finishWaitlistOffer(current,offer,origin,outcome,providerId):null,channel);
   continue;
  }
  const saved=await changeChat(companyId,phone,current=>current&&current.revision===c.revision&&current.followUpTask?.id===c.followUpTask?.id?recordAgendaWaitlistCheck(current,result):null,channel);
  if(saved.changed)changed++;
 }
 return changed;
}
