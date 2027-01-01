import {chatActorWithJobTitle} from "../../../../../lib/chatdesk-operator-identity-store";
import {displayChatMessage} from "@/lib/chatdesk-local";
import {directoryNamesForVisibleChats} from "@/lib/chatdesk-directory-name-store";
import {findWhatsAppTextQuote,type VerifiedWhatsAppQuote} from "@/lib/whatsapp-history-media";
import {unresolvedMessageSummary} from "@/lib/chatdesk-unresolved-inbox";
import {originMatchesChat,verifiedWhatsAppOrigin,manualWhatsAppOriginAllowed,hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat,changeChat,listFullVisibleChats,chatSettings} from "@/lib/chatdesk-store";
import {chatQueueSummary,canReadChat,applyChatCommand,ChatPendingChanged,canMarkChatAnswered,visibleChatSectors} from "@/lib/chatdesk-local";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig,extraConnectionState,provisionExtraConnection} from "@/lib/evolution-extra-channel";
import {additionalChannel,additionalChannelScope,type AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import {chatWebhookToken} from "@/lib/chatdesk-events";
import {requiredSecret} from "@/lib/security-env";
import {evolutionRequestWithConfig,sendEvolutionTextWithConfig} from "@/lib/proar-evolution";
import {tenantSlugFromHost} from "@/lib/tenant-host";
import {isWhatsAppContactBlocked} from "@/lib/whatsapp-channel-optout";
import {readChannelProfile,saveChannelProfile} from "@/lib/whatsapp-channel-profile-store";
import {pinnedChannelPilot} from "@/lib/whatsapp-channel-profile";
import {completeChatSend} from "@/lib/chatdesk-delivery";

export const runtime="nodejs";
export const maxDuration=60;
type Context={params:Promise<{channel:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const sameOrigin=(request:NextRequest)=>request.headers.get("sec-fetch-site")==="same-origin"&&(!request.headers.get("origin")||request.headers.get("origin")===request.nextUrl.origin);
const validPhone=(phone:unknown):phone is string=>typeof phone==="string"&&/^[1-9]\d{9,14}$/.test(phone);

function receptionUrl(request:NextRequest,access:NonNullable<ReturnType<typeof chatAccess>>,channel:AdditionalWhatsAppChannel){
  const slug=tenantSlugFromHost(request.nextUrl.hostname);
  if(slug&&slug!==access.session.companySlug)throw new Error("Sessão não pertence a esta empresa.");
  const direct=slug&&slug===access.session.companySlug&&request.nextUrl.protocol==="https:"&&!request.nextUrl.port;
  const configured=direct?request.nextUrl.origin:process.env.PROAR_WHATSAPP_WEBHOOK_BASE_URL;
  if(!configured)throw new Error("Endereço de recebimento ainda não configurado.");
  const base=new URL(configured);
  if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.pathname!=="/"||!/(^|\.)(proar\.online|proar\.app)$/.test(base.hostname))throw new Error("Endereço de recebimento inválido.");
  return new URL("api/whatsapp/channels/events/"+encodeURIComponent(access.companyId)+"/"+channel,base).href;
}
export async function GET(request:NextRequest,context:Context){
  const access=chatAccess(request);
  if(!access)return reply({error:"Não autorizado."},403);
  try{
    const channel=additionalChannel((await context.params).channel);
    await assertActiveWhatsAppCompany(access.companyId);
    if(request.nextUrl.searchParams.has("profile"))return reply({profile:await readChannelProfile(access.companyId,channel)});
    if(request.nextUrl.searchParams.has("connection")){
      const config=extraEvolutionConfig(access.companyId,channel);
      if(!config)return reply({configured:false,state:"close"});
      const state=await extraConnectionState(config);
      const origin=state.state==="open"?await verifiedWhatsAppOrigin(config,channel):null;
      const review=access.actor.admin?await unresolvedMessageSummary(access.companyId,channel).catch(()=>null):undefined;
      return reply({configured:true,...state,accountNumber:origin?.accountNumber,review});
    }
    const phone=request.nextUrl.searchParams.get("phone");
    if(phone){
      if(!validPhone(phone))return reply({error:"Telefone inválido."},400);
      const chat=await readChat(access.companyId,phone,channel);
      if(!chat||!canReadChat(access.actor,chat))return reply({error:"Atendimento indisponível."},404);
      const [namedChat]=await directoryNamesForVisibleChats(access,[chat]);
      const {pendingDeliveryReceipts:_pending,...visible}=namedChat;
      const canManage=access.actor.admin||access.actor.writeSectors.includes(chat.sector);
      return reply({chat:{...visible,messages:chat.messages.map(displayChatMessage),requests:[]},canManage,canMarkAnswered:canMarkChatAnswered(access.actor,chat,Date.now()),canReply:!chat.optOut&&chat.messages.some(message=>message.direction==="in")&&canManage&&(access.actor.admin||!chat.assignee||chat.assignee===access.actor.username)});
    }
    const offset=Number(request.nextUrl.searchParams.get("offset")||0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply({error:"Página inválida."},400);
    const queue=await listFullVisibleChats(access.companyId,access.actor,offset,50,channel);
    return reply({...queue,visibleSectors:visibleChatSectors(access.actor),items:await directoryNamesForVisibleChats(access,queue.items.map(chatQueueSummary))});
  }catch{return reply({error:"Não foi possível consultar este canal de WhatsApp."},503);}
}
export async function POST(request:NextRequest,context:Context){
  if(!sameOrigin(request))return reply({error:"Origem inválida."},403);
  const access=chatAccess(request);
  if(!access)return reply({error:"Não autorizado."},403);
  try{
    const channel=additionalChannel((await context.params).channel);
    const raw=await request.text();if(raw.length>12000)return reply({error:"Solicitação muito grande."},413);
    const body=JSON.parse(raw);
    if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Solicitação inválida."},400);
    await assertActiveWhatsAppCompany(access.companyId);
    if(body.action==="assistantPilot"){
      if(!access.actor.admin||request.headers.get("X-Proar-Company-ID")!==access.companyId||typeof body.enabled!=="boolean")return reply({error:"Somente a gestão configura o piloto."},403);
      const profile=await readChannelProfile(access.companyId,channel);
      if(body.revision!==profile.revision)return reply({error:"Configuração mudou. Atualize."},409);
      if(!body.enabled)return reply({profile:await saveChannelProfile(access.companyId,channel,profile,null),message:"Piloto pausado."});
      const settings=await chatSettings(access.companyId),config=extraEvolutionConfig(access.companyId,channel);
      if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||settings.companyId!==access.companyId||!settings.botEnabled||!settings.botActivatedAt||!settings.botTestPhone||!config)return reply({error:"Piloto indisponível: configure o número de teste, a IA e a autorização operacional."},409);
      const origin=await verifiedWhatsAppOrigin(config,channel);
      if(!origin.accountNumber||origin.accountNumber!==body.expectedAccountNumber)return reply({error:"Confirme o número real deste WhatsApp."},409);
      return reply({profile:await saveChannelProfile(access.companyId,channel,profile,{accountNumber:origin.accountNumber,instance:origin.instance,activatedAt:new Date().toISOString()}),message:"Piloto restrito salvo. Somente novas mensagens do número de teste."});
    }
    if(body.action==="profile"){
      if(!access.actor.admin)return reply({error:"Somente a gestão configura canais."},403);
      return reply({profile:await saveChannelProfile(access.companyId,channel,body.profile)});
    }
    if(["claim","transfer","stage","note","markAnswered","markAttended","reopenAttended","pinChat","unpinChat","readChat","unreadChat","bot","followUp","completeFollowUp"].includes(body.action)){
      if(!validPhone(body.phone)||typeof body.requestId!=="string")return reply({error:"Operação inválida."},400);
      let releaseOrigin:Awaited<ReturnType<typeof verifiedWhatsAppOrigin>>|undefined;
      if(body.action==="bot"&&body.paused===false){
        if(!access.actor.admin||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Somente a gestão libera o piloto."},403);
        const settings=await chatSettings(access.companyId),profile=await readChannelProfile(access.companyId,channel),config=extraEvolutionConfig(access.companyId,channel);
        if(!config||!profile.assistantPilot)return reply({error:"Piloto não configurado."},409);
        releaseOrigin=await verifiedWhatsAppOrigin(config,channel);
        if(releaseOrigin.accountNumber!==body.expectedAccountNumber||!pinnedChannelPilot(profile,releaseOrigin,settings,body.phone,new Date().toISOString(),process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED==="true"))return reply({error:"Este contato não está autorizado no piloto."},409);
      }
      const result=await changeChat(access.companyId,body.phone,current=>{
        if(!current)throw new Error("Atendimento indisponível.");
        if(releaseOrigin&&(!originMatchesChat(current,releaseOrigin)||hasLegacyWhatsAppHistory(current)||current.optOut))throw new Error("Histórico ou autorização não comprovados.");
        if(body.action==="completeFollowUp"&&typeof body.taskId!=="string")throw new Error("Informe a tarefa a concluir.");
        const command=applyChatCommand(current,access.actor,{action:body.action,requestId:body.requestId,text:body.text,sector:body.sector,stage:body.stage,inboundId:body.inboundId,paused:body.paused,dueAt:typeof body.dueAt==="string"?body.dueAt:undefined,taskId:typeof body.taskId==="string"?body.taskId:undefined},new Date().toISOString());
        return command.replay?null:command.chat;
      },channel);
      return reply({saved:result.changed});
    }
    const config=extraEvolutionConfig(access.companyId,channel);
    if(!config)return reply({error:"Servidor de WhatsApp ainda não configurado."},409);
    if(body.action==="pair"){
      if(!access.actor.admin)return reply({error:"Somente a gestão conecta números."},403);
      const url=receptionUrl(request,access,channel);
      const token=chatWebhookToken(additionalChannelScope(access.companyId,channel),requiredSecret("PROAR_TENANT_MASTER_KEY"));
      const current=await provisionExtraConnection(config);
      const events=["MESSAGES_UPSERT","MESSAGES_UPDATE"];
      await evolutionRequestWithConfig(config,"webhook/set",{webhook:{enabled:true,url,headers:{"x-proar-webhook-secret":token},events,byEvents:false,base64:false}});
      const result=await evolutionRequestWithConfig(config,"webhook/find");
      const hook=result?.webhook||result;
      if(hook?.enabled!==true||hook.url!==url||hook.headers?.["x-proar-webhook-secret"]!==token||!Array.isArray(hook.events)||!events.every(event=>hook.events.includes(event)))throw new Error("O servidor não confirmou o recebimento do canal.");
      if(current.state==="open")return reply({configured:true,state:"open",exists:true});
      const connected=await evolutionRequestWithConfig(config,"instance/connect");
      const qr=connected?.base64;
      if(typeof qr!=="string"||qr.length>150000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(qr))return reply({error:"QR Code ainda indisponível. Tente novamente."},502);
      return reply({configured:true,state:"connecting",qr,exists:true});
    }
    if(body.action!=="send"||!validPhone(body.phone)||typeof body.text!=="string"||typeof body.requestId!=="string")return reply({error:"Operação inválida."},400);
    const phone=body.phone,requestId=body.requestId;
    const before=await readChat(access.companyId,phone,channel);
    if(!before||!canReadChat(access.actor,before)||(!access.actor.admin&&!access.actor.writeSectors.includes(before.sector)))return reply({error:"Atendimento indisponível."},403);
    if(!before.messages.some(message=>message.direction==="in"))return reply({error:"Este canal permite responder somente a conversas recebidas."},409);
    if(await isWhatsAppContactBlocked(access.companyId,phone))return reply({error:"O cliente solicitou a interrupção de mensagens."},409);
    if((await extraConnectionState(config)).state!=="open")return reply({error:"Canal desconectado. Nenhuma mensagem enviada."},409);
    const origin=await verifiedWhatsAppOrigin(config,channel);
    if(!manualWhatsAppOriginAllowed(before,origin,body.expectedAccountNumber,body.legacyConfirmed))return reply({error:"Confirme o número real e o histórico antes de enviar. Nenhuma mensagem enviada."},409);
    let quoted:VerifiedWhatsAppQuote|undefined;
    if(body.quoteId!==undefined){
      if(typeof body.quoteId!=="string"||!["in","out"].includes(body.quoteDirection))return reply({error:"Citação inválida."},400);
      const matches=before.messages.filter(message=>message.id===body.quoteId&&message.direction===body.quoteDirection);
      if(matches.length!==1||matches[0].hiddenLocally||matches[0].remoteAction?.action==="deleteEveryone")return reply({error:"Mensagem original não localizada."},404);
      quoted=await findWhatsAppTextQuote(config,phone,matches[0]);
    }
    const messageActor=await chatActorWithJobTitle(access);
    const saved=await changeChat(access.companyId,phone,previous=>{
      if(!previous||!manualWhatsAppOriginAllowed(previous,origin,body.expectedAccountNumber,body.legacyConfirmed)||!previous.messages.some(message=>message.direction==="in"))throw new Error("Atendimento indisponível.");
      const result=applyChatCommand(previous,messageActor,{action:"send",requestId,text:body.text},new Date().toISOString());
      if(result.replay)return null;
      const reserved=result.chat.messages.find(message=>message.id===requestId);if(reserved){reserved.origin=origin;if(quoted)reserved.replyToId=quoted.key.id;}
      return result.chat;
    },channel);
    if(!saved.changed)return reply({status:"duplicate",message:"Operação já registrada. Confira o histórico."});
    let status="unknown",providerMessageId:string|undefined;
    try{
      const current=await readChat(access.companyId,phone,channel);
      const liveOrigin=await verifiedWhatsAppOrigin(config,channel);
      if(!current||liveOrigin.accountNumber!==origin.accountNumber||!originMatchesChat(current,liveOrigin)||!canReadChat(access.actor,current)||(!access.actor.admin&&(!access.actor.writeSectors.includes(current.sector)||current.assignee!==access.actor.username))||await isWhatsAppContactBlocked(access.companyId,phone))status="blocked-context";
      else{
        const outbound=saved.chat?.messages.find(message=>message.id===requestId);
        if(!outbound)throw new Error("Registro não encontrado.");
        const sent=await sendEvolutionTextWithConfig(config,phone,outbound.text,quoted);
        status=sent.status;providerMessageId=sent.messageId;
      }
    }catch{/* No automatic retry when provider acceptance is uncertain. */}
    await changeChat(access.companyId,phone,previous=>{
      const next=completeChatSend(previous,requestId,status,providerMessageId);
      if(!next||!providerMessageId)return next;
      const duplicate=next.messages.find(message=>message.id!==requestId&&message.direction==="out"&&message.providerMessageId===providerMessageId);
      if(duplicate)next.messages=next.messages.filter(message=>message!==duplicate).map(message=>message.id===requestId?{...message,deliveryStatus:duplicate.deliveryStatus||message.deliveryStatus}:message);
      return next;
    },channel);
    return reply({status,message:status==="accepted"?"Mensagem aceita pelo servidor.":status==="blocked-context"?"Envio bloqueado.":"Envio sem confirmação. Confira a conversa antes de repetir."});
  }catch(error){return reply({error:error instanceof Error?error.message:"Não foi possível executar a operação."},error instanceof ChatPendingChanged?409:400);}
}
