import {classifyClosedChatInbound,recordChatInbound,reopenChatForInbound} from "@/lib/chatdesk-reopen";
import {NextRequest,NextResponse} from "next/server";
import {additionalChannel,additionalChannelScope,type AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import {validChatWebhookToken,parseEvolutionInbound,parseEvolutionOutbound,parseEvolutionDelivery} from "@/lib/chatdesk-events";
import {requiredSecret} from "@/lib/security-env";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {changeChat} from "@/lib/chatdesk-store";
import {readChannelProfile} from "@/lib/whatsapp-channel-profile-store";
import {localTriage,type ChatConversation,type ChatSector} from "@/lib/chatdesk-local";
import {isMarketingRefusal} from "@/lib/chatdesk-marketing-consent";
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
    const profile=await readChannelProfile(companyId,channel);
    const inbound=parseEvolutionInbound(body,config.instance),outbound=parseEvolutionOutbound(body,config.instance),receipts=parseEvolutionDelivery(body,config.instance);
    for(const event of receipts)await changeChat(companyId,event.phone,current=>applyChatDeliveryReceipt(current,event),channel);
    for(const event of outbound)await changeChat(companyId,event.phone,current=>{
      if(current?.messages.some(message=>message.id===event.id||message.providerMessageId===event.id))return null;
      const next=current?structuredClone(current):initialChat(companyId,channel,event.phone,event.phone,event.at,profile.department);
      if(next.messages.length>=1500)throw new Error("Histórico cheio.");
      next.messages.push({id:event.id,direction:"out",text:event.text,at:event.at,actor:"WhatsApp",providerMessageId:event.id,mediaKind:event.mediaKind});
      next.updatedAt=new Date().toISOString();return next;
    },channel);
    for(const event of inbound)await changeChat(companyId,event.phone,current=>{
      if(current?.messages.some(message=>message.id===event.id&&message.direction==="in"))return null;
      const next=current?structuredClone(current):initialChat(companyId,channel,event.phone,event.name,event.at,profile.department);
      if(next.messages.length>=1500)throw new Error("Histórico cheio.");
      next.optOut||=localTriage(event.text).optOut||isMarketingRefusal(event.text);
      const disposition=classifyClosedChatInbound(next,event.at,Date.now());
      if(disposition==="reopen")reopenChatForInbound(next);
      if(disposition!=="historical"&&next.name===event.phone)next.name=event.name;
      recordChatInbound(next,{id:event.id,direction:"in",text:event.text,at:event.at,mediaKind:event.mediaKind,replyToId:event.replyToId},disposition==="historical");
      if(disposition!=="historical")next.updatedAt=new Date().toISOString();
      return next;
    },channel);
    return reply({received:inbound.length,outgoing:outbound.length,receipts:receipts.length});
  }catch{return reply({error:"Não foi possível processar o evento do canal."},503);}
}
