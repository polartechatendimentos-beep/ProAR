import {NextRequest,NextResponse} from "next/server";
import {chatAccess,changeChat,readChat} from "../../../../lib/chatdesk-store";
import {applyChatCommand,canReadChat} from "../../../../lib/chatdesk-local";
import {completeChatSend} from "../../../../lib/chatdesk-delivery";
import {assertActiveWhatsAppCompany,evolutionConnection} from "../../../../lib/evolution-tenant";
import {extraEvolutionConfig} from "../../../../lib/evolution-extra-channel";
import {additionalChannel} from "../../../../lib/whatsapp-channel-identity";
import {originMatchesChat,verifiedWhatsAppOrigin,manualWhatsAppOriginAllowed} from "../../../../lib/whatsapp-account-origin";
import {isWhatsAppContactBlocked,isWhatsAppMarketingBlocked} from "../../../../lib/whatsapp-channel-optout";
import {evolutionRequestWithConfig} from "../../../../lib/proar-evolution";
import {detectWhatsAppMedia,mediaCaption,safeMediaFilename,whatsAppMediaPayload} from "../../../../lib/chatdesk-whatsapp-media";
import {verifyAttendanceArtifact,artifactHash} from "@/lib/proar-attendance-artifact-proof";
import {requiredSecret} from "@/lib/security-env";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {financialArtifactMatches} from "@/lib/proar-financial-artifact-store";
import {authorizedFinancialArtifact} from "@/lib/proar-financial-artifact";
import {authorizedOrderReceipt} from "@/lib/proar-attendance-order-artifact";
import {hasPermission} from "@/lib/permissions";
import {maxWhatsAppImageBytes} from "../../../../lib/chatdesk-whatsapp-image";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {prospectWhatsAppOrigin} from "@/lib/proar-whatsapp-prospect-origin";
import {prospectFolderAllowed} from "@/lib/chatdesk-prospect-campaign";
import {prospectFolderRequestId} from "@/lib/chatdesk-prospect-folder-id";
import {broadcastAudiencePreview} from "@/lib/chatdesk-broadcast-draft";
import {optOutText} from "@/lib/chatdesk-prospect-sdr";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(message:string,status:number,folderStatus?:string)=>NextResponse.json({message,...(folderStatus?{folderStatus}:{})},{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(req:NextRequest){
 const access=chatAccess(req);
 if(!access||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.get("origin")!==req.nextUrl.origin)return reply("Acesso negado.",403);
 const len=Number(req.headers.get("content-length"));
 if(!len||len>4200000)return reply("Selecione um arquivo de até 4 MB.",413);
 try{
  const data=await req.formData(),file=data.get("file"),phone=String(data.get("phone")),rawChannel=data.get("channel");
  let requestId=String(data.get("requestId"));
  if(!(file instanceof File)||!file.size||file.size>maxWhatsAppImageBytes||!/^\d{10,15}$/.test(phone)||!(/^[a-f0-9-]{36}$/i.test(requestId)))return reply("Arquivo ou conversa inválida.",400);
  const channel=rawChannel===null||rawChannel==="principal"?undefined:additionalChannel(rawChannel);
  const kind=detectWhatsAppMedia(file.type,new Uint8Array(await file.slice(0,12).arrayBuffer()),file.size);
  if(!kind)return reply("Formato de arquivo inválido. Use JPG, PNG, MP3, OGG, WEBM, MP4 ou PDF.",400);
  let caption:string;try{caption=mediaCaption(data.get("caption"),kind);}catch(error){return reply((error as Error).message,400);}
  const rawPlan=data.get("prospectPlanId"),rawLead=data.get("prospectLeadId"),rawRevision=data.get("prospectRevision");
  const prospectMode=rawPlan!==null||rawLead!==null||rawRevision!==null;
  const folder=prospectMode?{planId:String(rawPlan),leadId:String(rawLead),revision:Number(rawRevision)}:null;
  if(folder&&(!access.actor.admin||typeof rawChannel!=="string"||!(rawChannel==="principal"||channel)||kind!=="foto"||data.get("artifactProof")!==null||typeof rawPlan!=="string"||!/^([0-9a-f-]{36})$/i.test(rawPlan)||typeof rawLead!=="string"||!rawLead.trim()||typeof rawRevision!=="string"||!/^\d+$/.test(rawRevision)||!Number.isSafeInteger(folder.revision)||!caption.includes(optOutText)))return reply("Reveja o folder, o destinatário e a instrução de recusa.",400,"blocked");
  const prospectSender=folder?await prospectWhatsAppOrigin(access.companyId):null;
  if(folder&&(!prospectSender||prospectSender.channel!==(channel??"principal")||prospectSender.accountNumber!==data.get("expectedAccountNumber")))return reply("Número de prospecção não confirmado. Nenhum outro número será usado.",409,"blocked");
  if(folder)requestId=prospectFolderRequestId(access.companyId,phone,new Uint8Array(await file.arrayBuffer()));
  let folderPlanName="";
  const folderAllowed=async (chat:Awaited<ReturnType<typeof readChat>>)=>{
   if(!folder)return true;
   if(!chat||!prospectSender||!originMatchesChat(chat,prospectSender)||!chat.messages.some(message=>message.direction==="in"&&message.origin?.accountNumber===prospectSender.accountNumber&&message.origin.channel===prospectSender.channel&&message.origin.instance===prospectSender.instance)||await isWhatsAppMarketingBlocked(access.companyId,phone))return false;
   const {state}=await readProspectState(access.companyId);
   const allowed=prospectFolderAllowed(state,access.companyId,folder.planId,folder.leadId,phone,folder.revision,{companyId:chat.companyId,phone:chat.phone,optOut:chat.optOut,marketingConsent:chat.marketingConsent},Date.now());
   if(allowed)folderPlanName=state.plans.find(plan=>plan.id===folder.planId)?.name||"";
   return allowed;
  };
  await assertActiveWhatsAppCompany(access.companyId);
  const config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return reply("Conecte o WhatsApp deste número.",409);
  const before=await readChat(access.companyId,phone,channel);
  if(!before||!canReadChat(access.actor,before)||(!access.actor.admin&&!access.actor.writeSectors.includes(before.sector)))return reply("Atendimento indisponível.",403);
  if(channel&&!before.messages.some(message=>message.direction==="in"))return reply("Este canal permite responder somente a conversas recebidas.",409);
  if(before.optOut||await isWhatsAppContactBlocked(access.companyId,phone))return reply("O cliente solicitou a interrupção de mensagens.",409);
  if(folder&&!await folderAllowed(before))return reply("Consentimento ou pesquisa mudou. Confira o público novamente.",409,"blocked");
  const state=await evolutionRequestWithConfig(config,"instance/connectionState");
  if(state?.instance?.state!=="open")return reply("WhatsApp desconectado. Nenhum arquivo enviado.",409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(folder&&(!prospectSender||origin.accountNumber!==prospectSender.accountNumber||origin.instance!==prospectSender.instance||origin.channel!==prospectSender.channel))return reply("A conexão de prospecção mudou. Nenhum arquivo enviado.",409,"blocked");
  if(!manualWhatsAppOriginAllowed(before,origin,data.get("expectedAccountNumber"),folder?false:data.get("legacyConfirmed")==="true"))return reply("Confirme o número real e o histórico antes de enviar. Nenhum arquivo enviado.",409);
  const artifactValue=data.get("artifactProof"),artifact=artifactValue==null?null:verifyAttendanceArtifact(artifactValue,requiredSecret("PROAR_TENANT_MASTER_KEY"));
  if(artifactValue!=null&&!artifact)return reply("Documento preparado expirou ou não foi confirmado. Gere novamente.",409);
  if(artifact){
   if(kind!=="documento"||artifact.companyId!==access.companyId||artifact.actor!==access.actor.username||artifact.phone!==phone||artifact.origin.channel!==origin.channel||artifact.origin.accountNumber!==origin.accountNumber||artifact.origin.instance!==origin.instance||artifact.chatRevision!==before.revision||artifact.requestId!==requestId||!hasPermission(access.session,"clientes.visualizar")||artifact.sha256!==artifactHash(new Uint8Array(await file.arrayBuffer())))return reply("Documento ou destinatário mudou. Gere novamente.",409);
   const {state:erp}=await loadAutonomousState(access.companyId);
   const modules=access.session.entitledModules,entitled=(name:string)=>!Array.isArray(modules)||modules.includes(name),fiscal=artifact.kind==="nfse";
   const financialRole=!/^(tecnico|prestador)/.test(access.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase());
   const allowed=artifact.kind==="os-report"?entitled("Ordens de serviço")&&hasPermission(access.session,"os.visualizar"):financialRole&&(fiscal?entitled("Central Fiscal")&&entitled("Ordens de serviço")&&hasPermission(access.session,"os.visualizar")&&hasPermission(access.session,"fiscal.consultar"):entitled("Financeiro")&&hasPermission(access.session,"financeiro.visualizar"));
   const financialTarget=artifact.kind==="os-report"?null:authorizedFinancialArtifact(erp,access.companyId,before,origin,artifact.eventId,artifact.kind,artifact.recordId);
   const current=artifact.kind==="os-report"?authorizedOrderReceipt(erp,access.companyId,before,origin,artifact.eventId,artifact.recordId,undefined):financialTarget&&await financialArtifactMatches(access.companyId,financialTarget,artifact.sha256);
   if(!entitled("Clientes")||!allowed||erp._revision!==artifact.stateRevision||!current)return reply("Registro ou autorização mudou após a geração. Gere novamente.",409);
  }
  const name=safeMediaFilename(file.name,kind);
  const saved=await changeChat(access.companyId,phone,chat=>{
   if(!chat||artifact&&chat.revision!==artifact.chatRevision||!manualWhatsAppOriginAllowed(chat,origin,data.get("expectedAccountNumber"),folder?false:data.get("legacyConfirmed")==="true")||(channel&&!chat.messages.some(message=>message.direction==="in")))throw Error("Atendimento indisponível.");
   if(folder){if(broadcastAudiencePreview(access.companyId,[{companyId:chat.companyId,phone:chat.phone,optOut:chat.optOut,marketingConsent:chat.marketingConsent}],Date.now(),true).eligible!==1)throw Error("Consentimento não confirmado.");if(chat.messages.some(message=>message.id===requestId))return null;}
   const result=applyChatCommand(chat,access.actor,{action:"send",requestId,text:kind+" · "+name+(caption?"\n"+caption:"")},new Date().toISOString());
   if(result.replay)return null;
   const message=result.chat.messages.find(m=>m.id===requestId)!;message.mediaKind=kind;message.mediaFileName=name;message.origin=origin;if(folder)message.prospectFolder={planId:folder.planId,leadId:folder.leadId,planName:folderPlanName};
   return result.chat;
  },channel);
  if(!saved.changed)return reply("Solicitação já registrada. Confira o histórico.",200,folder?"already_registered":undefined);
  let id:string|undefined,status="unknown";
  try{
   const latest=await readChat(access.companyId,phone,channel),currentOrigin=await verifiedWhatsAppOrigin(config,channel??"principal");
   if(!latest||!canReadChat(access.actor,latest)||(!access.actor.admin&&(!access.actor.writeSectors.includes(latest.sector)||latest.assignee!==access.actor.username))||latest.optOut||await isWhatsAppContactBlocked(access.companyId,phone)||currentOrigin.accountNumber!==origin.accountNumber||!originMatchesChat(latest,currentOrigin))status="blocked-context";
   else if(folder&&(!prospectSender||currentOrigin.channel!==prospectSender.channel||currentOrigin.accountNumber!==prospectSender.accountNumber||currentOrigin.instance!==prospectSender.instance||!await folderAllowed(latest)))status="blocked-context";
   else if(artifact&&!await (async()=>{
    if(!verifyAttendanceArtifact(artifactValue,requiredSecret("PROAR_TENANT_MASTER_KEY"))||latest.messages.findLast(m=>m.direction==="in")?.id!==artifact.eventId)return false;
    const {state:erp}=await loadAutonomousState(access.companyId);if(erp._revision!==artifact.stateRevision)return false;
    if(artifact.kind==="os-report")return Boolean(authorizedOrderReceipt(erp,access.companyId,latest,currentOrigin,artifact.eventId,artifact.recordId,undefined));
    const f=authorizedFinancialArtifact(erp,access.companyId,latest,currentOrigin,artifact.eventId,artifact.kind,artifact.recordId);return Boolean(f&&await financialArtifactMatches(access.companyId,f,artifact.sha256));
   })())status="blocked-context";
   else{
    const media=Buffer.from(await file.arrayBuffer()).toString("base64"),payload=whatsAppMediaPayload(phone,kind,file.type,media,name,caption);
    const response=await evolutionRequestWithConfig(config,payload.path,payload.body);
    const key=response?.key;
    if(typeof key?.id==="string"&&key.id.trim()&&(!key.remoteJid||key.remoteJid===phone+"@s.whatsapp.net")&&key.fromMe!==false){id=key.id;status="accepted";}
   }
  }catch{/* No auto retry after uncertain acceptance. */}
  await changeChat(access.companyId,phone,chat=>{
   const next=completeChatSend(chat,requestId,status,id);
   if(!next||!id)return next;
   const duplicate=next.messages.find(message=>message.id!==requestId&&message.direction==="out"&&message.providerMessageId===id);
   if(duplicate)next.messages=next.messages.filter(message=>message!==duplicate).map(message=>message.id===requestId?{...message,deliveryStatus:duplicate.deliveryStatus||message.deliveryStatus}:message);
   return next;
  },channel);
  return reply(id?"Arquivo aceito pelo WhatsApp.":status==="blocked-context"?"Envio bloqueado. Confira número e permissões.":"Envio sem confirmação. Confira o histórico antes de repetir.",id?200:status==="blocked-context"?409:502,folder?(id?"accepted":status==="blocked-context"?"blocked":"uncertain"):undefined);
 }catch{return reply("Não foi possível confirmar o envio. Confira a conversa e suas permissões.",409);}
}
