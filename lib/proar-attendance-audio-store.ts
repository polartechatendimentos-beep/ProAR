import {chatSettings,readChat} from "./chatdesk-store";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {findWhatsAppAttachment} from "./whatsapp-history-media";
import {readStoredOpenAiIntegration,getOpenAiCredential} from "./openai-credential";
import {prepareAudioEvidence,verifiedAudioMessage} from "./proar-attendance-audio-evidence";
import {transcribeTenantAudio} from "./proar-tenant-audio-transcription";
/** Not exposed to a route yet. An authorized operator's explicit action is
 * needed before reaching this function. Platform and tenant switches are off
 * by default. Do not invoke on automatically processed customer messages. */
export async function prepareTenantAudioEvidence(input:{companyId:string;phone:string;messageId:string;origin:WhatsAppOrigin;authorized:boolean}){
 const {companyId,phone,origin}=input;
 if(process.env.PROAR_ATTENDANCE_AUDIO_ENABLED!=="true"||!input.authorized||! /^[a-zA-Z0-9_-]{1,80}$/.test(companyId)||! /^[1-9]\d{9,14}$/.test(phone))return {status:"disabled" as const};
 const channel=origin.channel==="principal"?undefined:origin.channel;
 const [settings,chat,stored]=await Promise.all([chatSettings(companyId),readChat(companyId,phone,channel),readStoredOpenAiIntegration(companyId)]);
 if(settings.companyId!==companyId||!settings.profile?.audioTranscriptionEnabled||!chat)return {status:"disabled" as const};
 if(!stored?.enabled||stored.validation_status!=="valid"||stored.validation_source!=="company"||!stored.encrypted_api_key)return {status:"credential_unavailable" as const};
 const credential=await getOpenAiCredential(companyId);
 if(!credential||credential.source!=="company")return {status:"credential_unavailable" as const};
 const now=Date.now(),eligible={companyId,chat,messageId:input.messageId,origin,enabled:true,authorized:true,now};
 if(!verifiedAudioMessage(eligible))return {status:"invalid_audio" as const};
 const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
 const config=await resolveVerifiedSender(companyId,origin,lookup,verifiedWhatsAppOrigin);
 if(!config)return {status:"unverified_origin" as const};
 let providerStatus:string="unreadable";
 const draft=await prepareAudioEvidence(eligible,{
  provider:"openai:gpt-transcribe",
  verifyOrigin:async(id,expected)=>Boolean(await resolveVerifiedSender(id,expected,lookup,verifiedWhatsAppOrigin)),
  readAttachment:async(current,message)=>findWhatsAppAttachment(config,current.phone,message),
  transcribe:async(media)=>{
   const [fresh,latest,updatedCredential]=await Promise.all([chatSettings(companyId),readChat(companyId,phone,channel),readStoredOpenAiIntegration(companyId)]);
   if(fresh.revision!==settings.revision||fresh.companyId!==companyId||!fresh.profile?.audioTranscriptionEnabled||!latest||!verifiedAudioMessage({...eligible,chat:latest,now:Date.now()})||!updatedCredential?.enabled||updatedCredential.validation_status!=="valid"||updatedCredential.validation_source!=="company"||updatedCredential.encrypted_api_key!==stored.encrypted_api_key){providerStatus="context_changed";return null;}
   const outcome=await transcribeTenantAudio(credential,media);providerStatus=outcome.status;
   return outcome.status==="review_required"?outcome.text:null;
  }
 });
 return draft?{status:"review_required" as const,draft}:{status:providerStatus};
}
