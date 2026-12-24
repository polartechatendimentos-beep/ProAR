import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {originMatchesChat,verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {readWhatsAppHistory} from "@/lib/whatsapp-history-media";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access)return reply({error:"Não autorizado."},403);
 try{
  // Import is deliberately not performed: older provider rows may predate
  // the verified phone binding or a re-pair. This is a read-only consultation.
  const p=request.nextUrl.searchParams,phone=p.get("phone")||"",rawChannel=p.get("channel"),page=Number(p.get("page")||1);
  if(!/^[1-9]\d{9,14}$/.test(phone)||!rawChannel||!Number.isInteger(page)||page<1||page>1000)return reply({error:"Consulta inválida."},400);
  const channel=rawChannel==="principal"?undefined:additionalChannel(rawChannel);
  await assertActiveWhatsAppCompany(access.companyId);
  const chat=await readChat(access.companyId,phone,channel);
  if(!chat||!canReadChat(access.actor,chat))return reply({error:"Atendimento indisponível."},404);
  const config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return reply({error:"WhatsApp indisponível."},503);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!origin.accountNumber||!originMatchesChat(chat,origin))return reply({error:"Número conectado não confirmado."},409);
  const history=await readWhatsAppHistory(config,phone,page);
  const after=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(after.accountNumber!==origin.accountNumber)return reply({error:"Número mudou durante a consulta."},409);
  const hidden=new Set(chat.messages.filter(m=>m.hiddenLocally||m.remoteAction?.action==="deleteEveryone"&&m.remoteAction.status==="accepted").map(m=>m.direction+":"+(m.providerMessageId||m.id)));
  return reply({...history,items:history.items.filter(m=>!hidden.has(m.direction+":"+m.id)),accountNumber:origin.accountNumber});
 }catch{return reply({error:"Não foi possível consultar o histórico no WhatsApp."},422);}
}
