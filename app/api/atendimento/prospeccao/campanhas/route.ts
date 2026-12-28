import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {previewProspectCampaign,prospectBlockKeys,accumulateProspectBlocks} from "@/lib/chatdesk-prospect-campaign";
import {prospectWhatsAppOrigin} from "@/lib/proar-whatsapp-prospect-origin";
import {originMatchesChat,hasLegacyWhatsAppHistory} from "@/lib/whatsapp-account-origin";
import {isWhatsAppMarketingBlocked} from "@/lib/whatsapp-channel-optout";
import type {BroadcastAudienceRecord} from "@/lib/chatdesk-broadcast-draft";
export const runtime="nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 const id=request.nextUrl.searchParams.get("id")||"";
 if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Pesquisa inválida."},400);
 try{
  const sender=await prospectWhatsAppOrigin(access.companyId);
  if(!sender)return reply({error:"WhatsApp de prospecção não confirmado. Nenhum outro número será usado."},409);
  const {state}=await readProspectState(access.companyId);
  const plan=state.plans.find(p=>p.id===id);
  if(!plan)return reply({error:"Pesquisa não encontrada."},404);
  const blocks=accumulateProspectBlocks(state.blocks||[],state.plans.flatMap(p=>p.leads),access.actor.username,new Date().toISOString());
  const keys=new Set(blocks.map(b=>b.key));
  const phones=[...new Set(plan.leads.filter(l=>plan.whatsapp&&l.distance<=plan.radius&&l.status==="qualificado"&&l.sdrDraft?.channel==="whatsapp"&&l.contact?.review==="revisado"&&l.contact.phone&&!prospectBlockKeys(l).some(k=>keys.has(k))).map(l=>l.contact!.phone))];
  const records=new Map<string,BroadcastAudienceRecord|null>();
  const checkedAt=new Date();
  const selected=phones.slice(0,50);
  for(let i=0;i<selected.length;i+=5){
   const batch=await Promise.all(selected.slice(i,i+5).map(async phone=>({phone,chat:await readChat(access.companyId,phone,sender.storageChannel),blocked:await isWhatsAppMarketingBlocked(access.companyId,phone)})));
   for(const {phone,chat,blocked} of batch)records.set(phone,blocked?{companyId:access.companyId,phone,optOut:true}:chat&&originMatchesChat(chat,sender)&&!hasLegacyWhatsAppHistory(chat)&&chat.messages.some(message=>message.direction==="in"&&message.origin?.accountNumber===sender.accountNumber&&message.origin.channel===sender.channel&&message.origin.instance===sender.instance)?{companyId:chat.companyId,phone:chat.phone,optOut:chat.optOut,marketingConsent:chat.marketingConsent}:null);
  }
  const rows=previewProspectCampaign(plan,blocks,access.companyId,records,checkedAt.getTime());
  const folderRecipients=rows.filter(row=>row.status==="whatsapp_consentido").flatMap(row=>{
   const phone=plan.leads.find(lead=>lead.id===row.id)?.contact?.phone;
   return phone?[{id:row.id,name:row.name,phone}]:[];
  });
  return reply({rows,folderRecipients,sender:{channel:sender.channel,accountNumber:sender.accountNumber},checkedAt:checkedAt.toISOString(),revision:state.revision,planName:plan.name,complete:phones.length<=50,checkedPhones:selected.length,totalPhones:phones.length,blockCount:blocks.length,mode:"review-only"});
 }catch{return reply({error:"Não foi possível verificar o público e os bloqueios. Nenhum resultado de autorização foi confirmado."},503);}
}
