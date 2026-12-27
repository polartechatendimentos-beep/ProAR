import {createHash} from "node:crypto";
import {supabaseRest} from "./supabase-rest";
import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {companyUrl,isReservedSlug,tenantSlugFromHost} from "./tenant-host";
import {evolutionConnection} from "./evolution-tenant";
import {verifiedWhatsAppOrigin,originMatchesChat,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {additionalChannel} from "./whatsapp-channel-identity";
import {ensureTechnicalRelay} from "./proar-technical-relay-store";
import {dispatchVerifiedEvolutionJob} from "./evolution-jobs";
import {technicalHandoffTargets} from "./proar-technical-recipients";
async function verifiedTenantLink(companyId:string,phone:string,channel:WhatsAppOrigin["channel"]){
 const res=await supabaseRest("proar_companies?select=id,status,slug&id=eq."+encodeURIComponent(companyId)+"&limit=1");
 if(!res.ok)return null;
 const rows=await res.json(),row=Array.isArray(rows)&&rows.length===1?rows[0]:null,slug=row?.slug;
 if(row?.id!==companyId||row.status!=="active"||typeof slug!=="string"||! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)||isReservedSlug(slug))return null;
 const url=new URL(companyUrl(slug));if(url.protocol!=="https:"||tenantSlugFromHost(url.hostname)!==slug)return null;
 url.pathname="/atendimento";url.searchParams.set("canal","whatsapp");if(channel==="principal")url.hash=new URLSearchParams({contato:phone}).toString();return url.href;
}
/** Notify designated staff, not the customer. The original chat stays paused
 * and visible to authorized staff. Each recipient has its own idempotent job;
 * unknown delivery is never retried blindly. */
export async function notifyTechnicalHandoff(companyId:string,phone:string,botId:string,origin:WhatsAppOrigin){
 // The existing dispatch job is bound to the physical original connection.
 // Additional connections require their own sender-specific dispatcher.
 const bridge=process.env.PROAR_TECHNICAL_RELAY_ENABLED==="true";
 if(origin.channel!=="principal"&&!bridge)return;
 const channel=origin.channel==="principal"?undefined:additionalChannel(origin.channel);
 const [settings,chat]=await Promise.all([chatSettings(companyId),readChat(companyId,phone,channel)]);
 if(settings.companyId!==companyId||!chat||!originMatchesChat(chat,origin))return;
 const targets=technicalHandoffTargets(settings,chat,botId,origin);
 if(!targets.length)return;
 const url=await verifiedTenantLink(companyId,phone,origin.channel);if(!url)return;
 const relay=bridge?await ensureTechnicalRelay(settings,chat,botId,origin):null;
 if(bridge&&!relay)return;
 const results=await Promise.all(targets.map(async recipient=>{
  const key="technical-handoff:"+createHash("sha256").update(JSON.stringify([companyId,origin.channel,origin.instance,origin.accountNumber,phone,botId,recipient.phone])).digest("hex");
  const text="Olá, "+recipient.name+"! A ProAR IA encaminhou um atendimento para sua equipe. Abra a conversa na Central e assuma se ainda estiver disponível: "+url+"\nO cliente continuará no WhatsApp original. Aviso interno da ProAR IA."+(relay?"\nPara assumir pelo seu WhatsApp, responda ASSUMIR "+relay.reference+". O primeiro responsável assume.":"");
  let status="unknown";
  try{
   const outcome=await dispatchVerifiedEvolutionJob(companyId,key,origin,recipient.phone,text,async()=>{
    const [current,latest]=await Promise.all([readChat(companyId,phone,channel),chatSettings(companyId)]);
    const config=channel?extraEvolutionConfig(companyId,channel):(await evolutionConnection(companyId))?.config;
    if(!config||!current||!originMatchesChat(current,origin)||latest.revision!==settings.revision||!technicalHandoffTargets(latest,current,botId,origin).some(r=>r.phone===recipient.phone))return false;
    const active=await verifiedWhatsAppOrigin(config,origin.channel);
    return active.accountNumber===origin.accountNumber&&active.instance===origin.instance;
   });
   status=outcome.status;
  }catch{/* Uncertain: staff still sees the original handoff in the Central. */}
  return {name:recipient.name,recipient:"••••"+recipient.phone.slice(-4),status};
 }));
 await changeChat(companyId,phone,current=>{
  if(!current||!originMatchesChat(current,origin)||current.assistantHandoffAt!==chat.assistantHandoffAt||!current.messages.some(m=>m.id===botId&&m.assistantDisposition==="handoff"))return null;
  return {...current,technicalTransferAlerts:{botId,at:new Date().toISOString(),results}};
 },channel);
}
