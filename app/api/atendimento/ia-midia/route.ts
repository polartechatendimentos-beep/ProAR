import {randomUUID} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatSettings,readChat,changeChat} from "@/lib/chatdesk-store";
import {canReadChat,type ChatConversation} from "@/lib/chatdesk-local";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {prepareTenantAudioEvidence} from "@/lib/proar-attendance-audio-store";
import {prepareTenantPhotoEvidence} from "@/lib/proar-attendance-photo-store";
import {attachReviewedAudioEvidence,verifiedAudioMessage,reviewedAudioText,type AudioEvidence} from "@/lib/proar-attendance-audio-evidence";
import {attachReviewedPhotoEvidence,verifiedPhotoMessage,reviewedPhotoReading,type PhotoEvidence} from "@/lib/proar-attendance-photo-evidence";
import {requiredSecret} from "@/lib/security-env";
import {signMediaReview,verifyMediaReview,reserveMediaAnalysis,type MediaProof} from "@/lib/proar-media-review-proof";
export const runtime="nodejs";
export const maxDuration=90;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const errors:Record<string,string>={disabled:"Análise de mídia desativada para esta empresa ou ambiente.",credential_unavailable:"A chave de IA da empresa não está validada.",invalid_audio:"Áudio indisponível, antigo ou não confirmado.",invalid_photo:"Foto indisponível, antiga ou não confirmada.",unverified_origin:"A origem da conta não foi confirmada.",rate_limited:"Limite temporário do provedor ou quota não confirmada. Confira os limites antes de tentar novamente.",quota_exhausted:"A OpenAI informou quota insuficiente. Confira saldo e limite da API; não troque a chave apenas por este aviso.",provider_unavailable:"Provedor de IA indisponível.",unreadable:"Não foi possível ler o anexo com segurança.",context_changed:"A conversa ou configuração mudou."};
export async function POST(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||request.headers.get("origin")!==request.nextUrl.origin||request.headers.get("sec-fetch-site")!=="same-origin"||!a.actor.canWrite)return reply({error:"Operação não autorizada."},403);
 let b:Record<string,unknown>;
 try{const raw=await request.text();if(raw.length>28000)throw Error();const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error();b=parsed;}catch{return reply({error:"Solicitação inválida."},422);}
 const {phone,accountNumber,channel:channelName,messageId,kind,action}=b;
 if(typeof phone!=="string"||typeof accountNumber!=="string"||![phone,accountNumber].every(n=>/^[1-9]\d{9,14}$/.test(n))||typeof channelName!=="string"||!["principal","2","3","4"].includes(channelName)||typeof messageId!=="string"||!messageId||messageId.length>512||!["audio","photo"].includes(String(kind))||!["prepare","review"].includes(String(action))||b.authorized!==true)return reply({error:"Confirme a origem e autorização deste anexo."},422);
 const channel=channelName==="principal"?undefined:additionalChannel(channelName);
 const canWrite=(c:ChatConversation)=>c.companyId===a.companyId&&c.phone===phone&&canReadChat(a.actor,c)&&(a.actor.admin||a.actor.writeSectors.includes(c.sector)&&(!c.assignee||c.assignee===a.actor.username));
 const resolve=async()=>{const cfg=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;return cfg?await verifiedWhatsAppOrigin(cfg,channel??"principal"):null;};
 const enabled=(s:Awaited<ReturnType<typeof chatSettings>>)=>s.companyId===a.companyId&&(kind==="audio"?process.env.PROAR_ATTENDANCE_AUDIO_ENABLED==="true"&&s.profile?.audioTranscriptionEnabled===true:process.env.PROAR_ATTENDANCE_PHOTO_ENABLED==="true"&&s.profile?.photoLabelEnabled===true);
 const eligible=(c:ChatConversation,o:WhatsAppOrigin)=>Boolean(o.accountNumber===accountNumber&&canWrite(c)&&(kind==="audio"?verifiedAudioMessage:verifiedPhotoMessage)({companyId:a.companyId,chat:c,messageId,origin:o,enabled:true,authorized:true,now:Date.now()}));
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const [chat,settings,origin]=await Promise.all([readChat(a.companyId,phone,channel),chatSettings(a.companyId),resolve()]);
  if(!chat||!origin||!eligible(chat,origin))return reply({error:"Anexo, atendimento ou conta não confirmados."},409);
  if(!enabled(settings))return reply({error:errors.disabled},403);
  const reviewed=kind==="audio"?reviewedAudioText(chat,messageId,origin):reviewedPhotoReading(chat,messageId,origin);
  if(reviewed!==null)return reply({saved:true,reviewed:true,reading:reviewed});
  const secret=requiredSecret("PROAR_TENANT_MASTER_KEY");
  if(action==="prepare"){
   const id=randomUUID();
   const claimed=await changeChat(a.companyId,phone,current=>current&&current.revision===chat.revision&&eligible(current,origin)?reserveMediaAnalysis(current,messageId,kind as "audio"|"photo",id,a.actor.username,Date.now()):null,channel);
   if(!claimed.changed||!claimed.chat)return reply({error:"Este anexo já foi solicitado ou a conversa mudou. Aguarde antes de tentar novamente."},409);
   const result=kind==="audio"?await prepareTenantAudioEvidence({companyId:a.companyId,phone,messageId,origin,authorized:true}):await prepareTenantPhotoEvidence({companyId:a.companyId,phone,messageId,origin,authorized:true});
   if(!("draft" in result)||!result.draft)return reply({error:errors[result.status]||errors.unreadable},409);
   const [current,fresh,live]=await Promise.all([readChat(a.companyId,phone,channel),chatSettings(a.companyId),resolve()]);
   if(!current||!live||live.instance!==origin.instance||current.revision!==claimed.chat.revision||fresh.revision!==settings.revision||!enabled(fresh)||!eligible(current,live))return reply({error:errors.context_changed},409);
   const proof:MediaProof={kind:kind as "audio"|"photo",actor:a.actor.username,settingsRevision:fresh.revision,chatRevision:current.revision,expiresAt:Date.now()+300000,draft:result.draft};
   return reply({proof,signature:signMediaReview(proof,secret),requiresReview:true});
  }
  const proof=b.proof as MediaProof;
  if(!verifyMediaReview(proof,b.signature,secret,Date.now())||proof.kind!==kind||proof.actor!==a.actor.username||proof.settingsRevision!==settings.revision||proof.chatRevision!==chat.revision||proof.draft.companyId!==a.companyId||proof.draft.phone!==phone||proof.draft.sourceId!==messageId||proof.draft.origin.accountNumber!==accountNumber||proof.draft.origin.channel!==origin.channel||proof.draft.origin.instance!==origin.instance)return reply({error:"Revisão inválida ou expirada. Confira o anexo novamente."},409);
  const [fresh,live]=await Promise.all([chatSettings(a.companyId),resolve()]);
  if(!live||live.instance!==origin.instance||fresh.revision!==settings.revision||!enabled(fresh))return reply({error:errors.context_changed},409);
  const saved=await changeChat(a.companyId,phone,current=>{
   if(!current||current.revision!==proof.chatRevision||!eligible(current,live))return null;
   return kind==="audio"&&typeof b.confirmedText==="string"?attachReviewedAudioEvidence(current,proof.draft as AudioEvidence,a.actor.username,b.confirmedText,Date.now()):kind==="photo"?attachReviewedPhotoEvidence(current,proof.draft as PhotoEvidence,a.actor.username,b.confirmedReading,Date.now()):null;
  },channel);
  const verified=saved.chat&&(kind==="audio"?reviewedAudioText(saved.chat,messageId,live):reviewedPhotoReading(saved.chat,messageId,live));
  if(!saved.changed||!verified)return reply({error:"Não foi possível confirmar a revisão. Atualize a conversa."},409);
  return reply({saved:true,reviewed:true,reading:verified});
 }catch{return reply({error:"Análise ou revisão não confirmada. Nenhuma mensagem foi enviada."},503);}
}
