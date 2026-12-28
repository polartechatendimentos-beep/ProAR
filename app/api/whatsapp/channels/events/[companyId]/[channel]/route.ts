import {parseEvolutionReactions} from "@/lib/chatdesk-events";
import {isDedicatedProspectNumber} from "@/lib/proar-whatsapp-purpose";
import {prospectFolderReply} from "@/lib/chatdesk-prospect-reply";
import {recordProspectFolderReply} from "@/lib/chatdesk-prospect-reply-store";
import {applyProviderReaction} from "@/lib/whatsapp-message-actions";
import {originMatchesChat,verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {preserveUnresolvedMessages} from "@/lib/chatdesk-unresolved-inbox";
import {handleTechnicalInbound} from "@/lib/proar-technical-relay-delivery";
import {NextRequest,NextResponse,after} from "next/server";
import {additionalChannel,additionalChannelScope,type AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import {validChatWebhookToken,parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery,unresolvedEvolutionMessages} from "@/lib/chatdesk-events";
import {requiredSecret} from "@/lib/security-env";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {isTechnicalRecipient} from "@/lib/proar-technical-recipients";
import {parseAppointmentReply} from "@/lib/chatdesk-actions";
import {recordAppointmentReply} from "@/lib/chatdesk-appointment-reply";
import {replyOnAdditionalPilot} from "@/lib/proar-additional-pilot";
import {pinnedChannelPilot} from "@/lib/whatsapp-channel-profile";
import {changeChat,chatSettings} from "@/lib/chatdesk-store";
import {refreshInboundCustomerMatch} from "@/lib/proar-inbound-customer-store";
import {readChannelProfile} from "@/lib/whatsapp-channel-profile-store";
import {localTriage,type ChatConversation,type ChatSector} from "@/lib/chatdesk-local";
import {isMarketingRefusal} from "@/lib/chatdesk-marketing-consent";
import {cancelPendingAutomaticReplies} from "@/lib/chatdesk-automatic-hold";
import {applyChatDeliveryReceipt} from "@/lib/chatdesk-delivery";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
function initialChat(companyId:string,channelId:AdditionalWhatsAppChannel,phone:string,name:string,at:string,sector:ChatSector):ChatConversation{
  return {companyId,channelId,phone,name,sector,stage:"Novo contato",assignee:"",revision:0,botPaused:true,optOut:false,messages:[],requests:[],updatedAt:at};
}
export async function POST(request:NextRequest,context:{params:Promise<{companyId:string;channel:string}>}){
  try{
    const {companyId,channel:rawChannel}=await context.params,channel=additionalChannel(rawChannel);
    if(!validChatWebhookToken(additionalChannelScope(companyId,channel),requiredSecret("PROAR_TENANT_MASTER_KEY"),request.headers.get("x-proar-webhook-secret")||""))return reply({error:"Não autorizado."},401);
    if(Number(request.headers.get("content-length")||0)>300000)return reply({error:"Evento muito grande."},413);
    const raw=await request.text();if(raw.length>300000)return reply({error:"Evento muito grande."},413);
    const body=JSON.parse(raw);
    await assertActiveWhatsAppCompany(companyId);
    const config=extraEvolutionConfig(companyId,channel);
    if(!config||body?.instance!==config.instance)return reply({error:"Instância inválida."},403);
    const unresolved=unresolvedEvolutionMessages(body,config.instance);
    await preserveUnresolvedMessages(companyId,channel,config.instance,unresolved);
    if(unresolved.length)console.warn("chatdesk-channel: unresolved_private_conversation",{channel,count:unresolved.length});
    const profile=await readChannelProfile(companyId,channel);
    const inbound=parseEvolutionInbound(body,config.instance),outbound=parseEvolutionOutbound(body,config.instance),receipts=parseEvolutionDelivery(body,config.instance);
    const reactions=parseEvolutionReactions(body,config.instance);
    const origin=inbound.length||outbound.length||receipts.length||reactions.length?await verifiedWhatsAppOrigin(config,channel):{channel,instance:config.instance};
    let held=unresolved.length,heldInbound=0,heldOutbound=0;
    for(const reaction of reactions)await changeChat(companyId,reaction.phone,current=>originMatchesChat(current,origin)?applyProviderReaction(current,reaction,origin):null,channel);
    for(const event of receipts)await changeChat(companyId,event.phone,current=>originMatchesChat(current,origin)?applyChatDeliveryReceipt(current,event):null,channel);
    for(const event of outbound){
      const result=await changeChat(companyId,event.phone,current=>{
      if(!originMatchesChat(current,origin))return null;
      if(current?.messages.some(message=>message.id===event.id||message.providerMessageId===event.id))return null;
      const next=current?structuredClone(current):initialChat(companyId,channel,event.phone,event.phone,event.at,profile.department);
      if(next.messages.length>=1500)throw new Error("Histórico cheio.");
      next.messages.push({id:event.id,origin,direction:"out",text:event.text,at:event.at,actor:"WhatsApp",providerMessageId:event.id,mediaKind:event.mediaKind,mediaFileName:event.mediaFileName});
      next.updatedAt=new Date().toISOString();
      if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED==="true"&&profile.assistantPilot&&!next.botPaused){
        const pending=next.messages.filter(m=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="dispatching"&&!m.providerMessageId);
        next.botPaused=true;delete next.assistantHandoffAt;delete next.assistantEchoHold;
        if(pending.length===1&&origin.accountNumber)next.assistantEchoHold={providerId:event.id,botId:pending[0].id,revision:next.revision+1};
        return cancelPendingAutomaticReplies(next);
      }
      return next;
    },channel);
      if(!originMatchesChat(result.chat,origin)){
        await preserveUnresolvedMessages(companyId,channel,origin.instance,[{id:event.id,direction:"out",remote:event.phone+"@s.whatsapp.net",at:event.at,text:event.text,mediaKind:event.mediaKind,reason:"account_mismatch",accountNumber:origin.accountNumber}]);held++;heldOutbound++;
      }
    }
    const pilotSettings=!isDedicatedProspectNumber(companyId,origin.accountNumber)&&process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED==="true"&&profile.assistantPilot?await chatSettings(companyId):null;
    for(const event of inbound){
      const result=await changeChat(companyId,event.phone,current=>{
      if(!originMatchesChat(current,origin))return null;
      if(current?.messages.some(message=>message.id===event.id&&message.direction==="in"))return null;
      const next=current?structuredClone(current):initialChat(companyId,channel,event.phone,event.name,event.at,profile.department);
      if(next.messages.length>=1500)throw new Error("Histórico cheio.");
      if(!current&&pilotSettings?.companyId===companyId&&event.phone!==origin.accountNumber&&!isTechnicalRecipient(pilotSettings.profile,event.phone)&&pinnedChannelPilot(profile,origin,pilotSettings,event.phone,event.at,true))next.botPaused=false;
      next.optOut||=localTriage(event.text).optOut||isMarketingRefusal(event.text);
      if(next.stage==="Concluído")next.stage="Novo contato";
      if(next.name===event.phone)next.name=event.name;
      next.messages.push({id:event.id,origin,direction:"in",text:event.text,at:event.at,mediaKind:event.mediaKind,mediaFileName:event.mediaFileName,replyToId:event.replyToId});
      next.updatedAt=new Date().toISOString();return next;
    },channel);
      if(!originMatchesChat(result.chat,origin)){
        await preserveUnresolvedMessages(companyId,channel,origin.instance,[{id:event.id,direction:"in",remote:event.phone+"@s.whatsapp.net",at:event.at,text:event.text,mediaKind:event.mediaKind,reason:"account_mismatch",accountNumber:origin.accountNumber}]);held++;heldInbound++;
      }else if(origin.accountNumber){
        await refreshInboundCustomerMatch(companyId,event.phone,origin,event.id,result.chat,channel);
        if(result.chat&&prospectFolderReply(result.chat,companyId,origin.accountNumber,event.id)?.interest)try{after(async()=>{try{await recordProspectFolderReply(companyId,event.phone,origin.accountNumber!,event.id,channel);}catch{console.warn("prospect-reply: crm_not_confirmed");}});}catch{/* no fallback */}
        if(isDedicatedProspectNumber(companyId,origin.accountNumber))continue;
        if(pilotSettings&&profile.assistantPilot&&!event.mediaKind&&result.changed)try{after(async()=>{try{const command=parseAppointmentReply(event.text);let appointmentHandled:boolean|undefined;if(command){appointmentHandled=false;try{appointmentHandled=await recordAppointmentReply(companyId,event,origin);}catch{/* no success claim */}}await replyOnAdditionalPilot(companyId,event.phone,event.id,origin,appointmentHandled);}catch{console.warn("additional-pilot: outcome_not_confirmed");}});}catch{/* no fallback send */}
        if(!event.mediaKind&&process.env.PROAR_TECHNICAL_RELAY_ENABLED==="true")try{after(async()=>{try{await handleTechnicalInbound({companyId,phone:event.phone,origin:{...origin,accountNumber:origin.accountNumber!},id:event.id,text:event.text,at:Date.parse(event.at)});}catch{console.warn("technical-relay: channel_command_not_confirmed");}});}catch{/* no fallback send */}
      }
    }
    return reply({received:inbound.length-heldInbound,outgoing:outbound.length-heldOutbound,receipts:receipts.length,held});
  }catch{return reply({error:"Não foi possível processar o evento do canal."},503);}
}
