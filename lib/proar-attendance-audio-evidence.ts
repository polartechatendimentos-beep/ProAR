import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
const audioMimes=["audio/ogg","audio/mpeg","audio/mp4","audio/wav","audio/webm"] as const;
const maxBytes=4*1024*1024;
export type AudioEvidence={companyId:string;phone:string;sourceId:string;origin:WhatsAppOrigin;at:string;text:string;status:"review_required";provider:string};
export type ReviewedAudioEvidence=Omit<AudioEvidence,"status">&{status:"reviewed";reviewedAt:string;reviewedBy:string};
type VerifiedAudio={bytes:Uint8Array;mime:string;kind:string};
type AudioInput={companyId:string;chat:ChatConversation;messageId:string;origin:WhatsAppOrigin;enabled:boolean;authorized:boolean;now:number};
type AudioDependencies={verifyOrigin:(companyId:string,origin:WhatsAppOrigin)=>Promise<boolean>;readAttachment:(chat:ChatConversation,message:ChatMessage)=>Promise<VerifiedAudio>;transcribe:(data:VerifiedAudio)=>Promise<unknown>;provider:string};
const same=(a:WhatsAppOrigin|undefined,b:WhatsAppOrigin)=>Boolean(a?.accountNumber&&a.accountNumber===b.accountNumber&&a.channel===b.channel&&a.instance===b.instance);
export function verifiedAudioMessage(input:AudioInput):ChatMessage|null{
 const {chat,companyId,origin,now}=input;
 if(!input.enabled||!input.authorized||!companyId||chat.companyId!==companyId||(chat.channelId??"principal")!==origin.channel||!origin.accountNumber||!origin.instance||chat.optOut||chat.stage==="Concluído"||!Number.isFinite(now))return null;
 const records=chat.messages.filter(m=>m.id===input.messageId);
 if(records.length!==1)return null;
 const msg=records[0],at=Date.parse(msg.at);
 return msg.direction==="in"&&msg.mediaKind==="áudio"&&!msg.hiddenLocally&&!msg.editedAt&&!(msg.remoteAction?.action==="deleteEveryone"&&msg.remoteAction.status==="accepted")&&same(msg.origin,origin)&&Number.isFinite(at)&&at<=now&&now-at<=24*3600000?msg:null;
}
/** A provider result is a draft observation, not verified facts or instructions.
 * No price, write, schedule, diagnosis or reply can result from it alone. */
export function normalizeAudioTranscript(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const text=value.normalize("NFC").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim();
 if(!text||text.length>6000||!/[\p{L}\p{N}]/u.test(text)||/^(?:\[inaud[ií]vel\]|\[sil[eê]ncio\]|inaud[ií]vel|sem [aá]udio|sil[eê]ncio)[.! ]*$/i.test(text))return null;
 return text;
}
/** Inject the provider only after the tenant explicitly authorizes it and
 * a live scoped credential is validated. Never sends or mutates a chat.
 * Attachment retrieval must perform the original provider's exact-ID checks. */
export async function prepareAudioEvidence(input:AudioInput,deps:AudioDependencies):Promise<AudioEvidence|null>{
 const message=verifiedAudioMessage(input);
 if(!message||!deps.provider.trim()||!await deps.verifyOrigin(input.companyId,input.origin))return null;
 const attachment=await deps.readAttachment(input.chat,message);
 if(attachment.kind!=="áudio"||!(audioMimes as readonly string[]).includes(attachment.mime)||!(attachment.bytes instanceof Uint8Array)||attachment.bytes.byteLength===0||attachment.bytes.byteLength>maxBytes)return null;
 if(!await deps.verifyOrigin(input.companyId,input.origin))return null;
 const transcript=normalizeAudioTranscript(await deps.transcribe(attachment));
 if(!transcript)return null;
 return {companyId:input.companyId,phone:input.chat.phone,sourceId:message.id,origin:{...input.origin},at:message.at,text:transcript,status:"review_required",provider:deps.provider.slice(0,60)};
}
/** Use only a draft bound to a new, exact original audio record and an
 * authorized reviewer. Do not rewrite the original text or use a transcript
 * fetched from another account. Manual approval cannot silently send a reply. */
export function attachReviewedAudioEvidence(chat:ChatConversation,input:AudioEvidence,reviewer:string,confirmedText:string,now:number):ChatConversation|null{
 const msg=chat.messages.find(m=>m.id===input.sourceId);
 if(input.status!=="review_required"||chat.companyId!==input.companyId||chat.phone!==input.phone||!msg||!reviewer.trim()||reviewer.length>120||!Number.isFinite(now)||msg.direction!=="in"||msg.mediaKind!=="áudio"||msg.hiddenLocally||msg.editedAt||msg.remoteAction?.action==="deleteEveryone"&&msg.remoteAction.status==="accepted"||chat.optOut||chat.stage==="Concluído"||!same(msg.origin,input.origin)||(chat.channelId??"principal")!==input.origin.channel||msg.at!==input.at||!normalizeAudioTranscript(input.text)||!normalizeAudioTranscript(confirmedText))return null;
 if(msg.audioEvidence)return null;
 const text=normalizeAudioTranscript(confirmedText)!;
 return {...chat,updatedAt:new Date(now).toISOString(),messages:chat.messages.map(m=>m.id===msg.id?{...m,audioEvidence:{...input,text,status:"reviewed",reviewedAt:new Date(now).toISOString(),reviewedBy:reviewer}}:m)};
}

/** For staff suggestions only; never feed this result into autonomous actions
 * without explicit customer confirmation of names, numbers, dates and models. */
export function reviewedAudioText(chat:ChatConversation,messageId:string,origin:WhatsAppOrigin){
 const m=chat.messages.find(row=>row.id===messageId),e=m?.audioEvidence;
 if(!m||!e||e.status!=="reviewed"||e.companyId!==chat.companyId||e.phone!==chat.phone||e.sourceId!==m.id||e.at!==m.at||m.direction!=="in"||m.mediaKind!=="áudio"||m.hiddenLocally||m.editedAt||m.remoteAction?.action==="deleteEveryone"&&m.remoteAction.status==="accepted"||!same(m.origin,origin)||!same(e.origin,origin)||!e.reviewedBy||!Number.isFinite(Date.parse(e.reviewedAt)))return null;
 return normalizeAudioTranscript(e.text);
}
