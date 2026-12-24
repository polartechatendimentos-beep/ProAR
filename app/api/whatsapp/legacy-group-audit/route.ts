import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin,originMatchesChat} from "@/lib/whatsapp-account-origin";
import {findLegacyGroupEvidence} from "@/lib/whatsapp-history-media";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(request:NextRequest){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
 const access=chatAccess(request);if(!access?.actor.admin)return reply({error:"Acesso restrito à gestão."},403);
 try{
  const phone=request.nextUrl.searchParams.get("phone")||"",raw=request.nextUrl.searchParams.get("channel");
  if(!/^[1-9]\d{9,14}$/.test(phone)||!raw)return reply({error:"Consulta inválida."},400);
  const channel=raw==="principal"?undefined:additionalChannel(raw);
  await assertActiveWhatsAppCompany(access.companyId);
  const chat=await readChat(access.companyId,phone,channel);
  if(!chat||!canReadChat(access.actor,chat))return reply({error:"Atendimento indisponível."},404);
  const config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return reply({error:"WhatsApp indisponível."},503);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!origin.accountNumber||!originMatchesChat(chat,origin))return reply({error:"Confirme o número antes de consultar."},409);
  const legacy=chat.messages.filter(m=>m.direction==="in"&&!m.origin?.accountNumber);
  const sample=legacy.slice(-8);
  const results=await Promise.all(sample.map(async m=>{try{return {proof:await findLegacyGroupEvidence(config,phone,m),failed:false};}catch{return {proof:null,failed:true};}}));
  const after=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(after.accountNumber!==origin.accountNumber)return reply({error:"Número alterado durante consulta."},409);
  return reply({totalLegacy:legacy.length,checked:sample.length,confirmed:results.filter(r=>r.proof).length,failed:results.filter(r=>r.failed).length});
 }catch{return reply({error:"Não foi possível conferir o histórico."},503);}
}
