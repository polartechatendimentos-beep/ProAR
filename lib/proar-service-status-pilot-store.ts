import {createHash} from "node:crypto";
import {databaseFetch} from "./supabase-rest";
import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {loadAutonomousState} from "./proar-autonomous-store";
import {crmConversationOrigin} from "./proar-crm-evidence";
import {planServiceStatusNotice,reserveServiceStatus,serviceStatusStillAllowed,completeServiceStatus} from "./proar-service-status-pilot";
import {dispatchVerifiedEvolutionJob,evolutionJobId,reserveLegacyEvolutionSource} from "./evolution-jobs";
import {authorizeAutomaticDelivery} from "./chatdesk-automatic-hold";
import {resolveVerifiedSender,verifiedSenderSource} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import type {LocalChatSettings} from "./chatdesk-local";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
export async function runServiceStatusPilot(companyId:string,settings:LocalChatSettings,attempted:Set<string>,deadline:number){
 const phone=settings.botTestPhone;if(process.env.PROAR_SERVICE_STATUS_PILOT_ENABLED!=="true"||settings.companyId!==companyId||!phone||!settings.autonomous?.serviceStatusNotifyEnabled||Date.now()>deadline-18000||await isWhatsAppContactBlocked(companyId,phone))return null;
 const {state,headers,url}=await loadAutonomousState(companyId);
 const chats=await Promise.all(([undefined,"2","3","4"] as const).map(async channel=>({channel,chat:await readChat(companyId,phone,channel)})));
 const candidates=chats.flatMap(({channel,chat})=>{
  if(!chat)return [];const origin=crmConversationOrigin(chat);if(!origin)return [];
  const notice=planServiceStatusNotice(state,settings,chat,origin);
  return notice?[{channel,chat,origin,notice}]:[];
 });
 if(candidates.length!==1)return null;
 const {channel,chat,origin,notice}=candidates[0];
 if(chats.filter(c=>c.chat?.orderId===notice.orderId).length!==1||attempted.has(evolutionJobId(companyId,notice.sourceId))||notice.legacySourceId&&attempted.has(evolutionJobId(companyId,notice.legacySourceId)))return null;
 // Any attempt under another physical account suppresses resend as well.
 for(const c of chats){const o=c.chat&&crmConversationOrigin(c.chat);if(o&&attempted.has(evolutionJobId(companyId,verifiedSenderSource(notice.sourceId,o))))return null;}
 const p=channel?await readChannelProfile(companyId,channel):null;
 if(channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||!p?.assistantPilot||p.assistantPilot.instance!==origin.instance||p.assistantPilot.accountNumber!==origin.accountNumber||Date.parse(notice.eventAt)<=Date.parse(p.assistantPilot.activatedAt)))return null;
 if(!await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin)||Date.now()>deadline-12000)return null;
 if(notice.legacySourceId&&!await reserveLegacyEvolutionSource(companyId,notice.legacySourceId,verifiedSenderSource(notice.sourceId,origin),phone))return null;
 // A tenant-wide immutable claim prevents restarting the same OS event
 // through another account even if the original chat was subsequently removed.
 const claimId="service-status-reservation:"+createHash("sha256").update(JSON.stringify([companyId,notice.sourceId])).digest("hex");
 const claimed=await databaseFetch(url+"?on_conflict=id",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({id:claimId,payload:{companyId,sourceId:notice.sourceId,claimedAt:new Date().toISOString()},updated_at:new Date().toISOString()})});
 if(!claimed.ok)return null;const rows=await claimed.json();if(!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==claimId)return null;
 const reserved=await changeChat(companyId,phone,c=>c&&c.revision===chat.revision?reserveServiceStatus(c,notice):null,channel);
 if(!reserved.changed||!reserved.chat)return null;
 let status="unknown",providerId:string|undefined;
 try{
  const result=await dispatchVerifiedEvolutionJob(companyId,notice.sourceId,origin,phone,notice.text,async()=>{
   if(process.env.PROAR_SERVICE_STATUS_PILOT_ENABLED!=="true"||Date.now()>deadline||await isWhatsAppContactBlocked(companyId,phone))return false;
   const [current,latest,currentProfile]=await Promise.all([chatSettings(companyId),loadAutonomousState(companyId),channel?readChannelProfile(companyId,channel):Promise.resolve(null)]);
   if(current.revision!==settings.revision||latest.state._revision!==state._revision||channel&&(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||currentProfile?.revision!==p?.revision))return false;
   const marked=await changeChat(companyId,phone,c=>c&&c.revision===reserved.chat!.revision&&serviceStatusStillAllowed(latest.state,current,c,notice)?authorizeAutomaticDelivery(c,notice.id):null,channel);
   return marked.changed;
  });
  status=result.status==="duplicate"?"unknown":result.status;
  if(result.status==="accepted"&&"messageId" in result&&typeof result.messageId==="string")providerId=result.messageId;
 }catch{/* Unknown outcome remains auditable; no blind retry. */}
 await changeChat(companyId,phone,c=>c?completeServiceStatus(c,notice,status,providerId):null,channel);
 return status;
}
