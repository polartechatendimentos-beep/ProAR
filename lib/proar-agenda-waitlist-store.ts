import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {checkAgendaWaitlist,recordAgendaWaitlistCheck} from "./proar-agenda-waitlist";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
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
  if(!c||!w||c.followUpTask?.status!=="Pendente"||w.origin.channel!==(channel??"principal"))continue;
  const origin=w.origin;
  if(channel){const p=await readChannelProfile(companyId,channel),pilot=p.assistantPilot;if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||!pilot||pilot.accountNumber!==origin.accountNumber||pilot.instance!==origin.instance||Date.parse(c.messages.find(m=>m.id===w.sourceEventId)?.at||"")<=Date.parse(pilot.activatedAt))continue;}
  if(!await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin))continue;
  const {state}=await loadAutonomousState(companyId),result=checkAgendaWaitlist(state,settings,c,origin,now);
  if(!result)continue;
  const [fresh,latest]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId)]);
  if(Date.now()>deadline||fresh.revision!==settings.revision||latest.state._revision!==state._revision||process.env.PROAR_WAITLIST_REVIEW_ENABLED!=="true"||await isWhatsAppContactBlocked(companyId,phone))continue;
  const saved=await changeChat(companyId,phone,current=>current&&current.revision===c.revision&&current.followUpTask?.id===c.followUpTask?.id?recordAgendaWaitlistCheck(current,result):null,channel);
  if(saved.changed)changed++;
 }
 return changed;
}
