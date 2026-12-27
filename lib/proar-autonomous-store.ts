import {resolveTenantDb,tenantHeaders} from "./tenant-rest";
import {databaseFetch,commitNeonOperationalState,PRIMARY_DATABASE_URL} from "./supabase-rest";
import {prepareOperationalState,independentOperationalRows} from "./operational-ledger";
import {chatSettings,readChat} from "./chatdesk-store";
import {autonomousAllowed,confirmedOffer,sameAutonomousOffer,persistedAutonomousBooking,prepareConfirmedAutonomousBooking,type AutonomousOffer} from "./proar-autonomous-plan";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import {pinnedChannelPilot} from "./whatsapp-channel-profile";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,originMatchesChat,hasLegacyWhatsAppHistory} from "./whatsapp-account-origin";
import {additionalChannel} from "./whatsapp-channel-identity";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import type {ActionState} from "./chatdesk-actions";
export async function loadAutonomousState(companyId:string){
 const db=await resolveTenantDb(companyId);if(!db.url||!db.key)throw Error("Base não disponível.");
 const id=db.dedicated?"main":companyId,headers=tenantHeaders(db.key),url=db.url+"/rest/v1/proar_state";
 const response=await databaseFetch(url+"?id=eq."+encodeURIComponent(id)+"&select=payload&limit=1",{headers,cache:"no-store"});
 const rows=response.ok?await response.json():null;
 const state=Array.isArray(rows)&&rows.length===1?rows[0]?.payload as ActionState&{_companyId?:string}:null;
 if(!state||state._companyId!==companyId||!Number.isSafeInteger(state._revision)||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)||!state.moduleRecords)throw Error("Base da empresa não confirmada.");
 return {state,db,id,headers,url};
}
/** Only the verified fresh webhook can call this. The ERP CAS prevents
 * double booking; re-read the chat and settings immediately before commit.
 * A failed/ambiguous write never produces a success reply. */
export async function commitAutonomousBooking(companyId:string,phone:string,eventId:string,account:string,offer:AutonomousOffer,additionalPilotRevision?:number){
 const channel=offer.channel&&offer.channel!=="principal"?additionalChannel(offer.channel):undefined;
 if(channel&&!Number.isSafeInteger(additionalPilotRevision))throw Error("Piloto não comprovado.");
 const validPilot=async(chat:NonNullable<Awaited<ReturnType<typeof readChat>>>,settings:Awaited<ReturnType<typeof chatSettings>>)=>{
  if(!channel)return true;
  const config=extraEvolutionConfig(companyId,channel);if(!config||process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true")return false;
  const [profile,origin,blocked]=await Promise.all([readChannelProfile(companyId,channel),verifiedWhatsAppOrigin(config,channel),isWhatsAppContactBlocked(companyId,phone)]);
  if(!await resolveVerifiedSender(companyId,origin,async(id,ch)=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch),verifiedWhatsAppOrigin))return false;
  const event=chat.messages.findLast(m=>m.direction==="in"),source=chat.messages.find(m=>m.direction==="in"&&m.id===offer.sourceEventId),activation=Math.max(Date.parse(profile.assistantPilot?.activatedAt||""),Date.parse(settings.botActivatedAt||""));
  return Boolean(settings.companyId===companyId&&profile.revision===additionalPilotRevision&&origin.accountNumber===account&&origin.instance===offer.instance&&!blocked&&!activeTechnicalChatOwner(chat,Date.now())&&!hasLegacyWhatsAppHistory(chat)&&originMatchesChat(chat,origin)&&event?.id===eventId&&source&&Date.parse(source.at)>activation&&pinnedChannelPilot(profile,origin,settings,phone,event.at,true));
 };
 for(let attempt=0;attempt<2;attempt++){
  const [settings,chat,storage]=await Promise.all([chatSettings(companyId),readChat(companyId,phone,channel),loadAutonomousState(companyId)]);
  if(!chat||!await validPilot(chat,settings)||!autonomousAllowed(settings,chat,eventId,account,Date.now(),channel??"principal")||!sameAutonomousOffer(confirmedOffer(chat,eventId,account),offer))throw Error("Confirmação ou atendimento mudou.");
  const p=prepareConfirmedAutonomousBooking(storage.state,settings,chat,offer);
  if(p.replay)return String(p.record.id);
  const validated=prepareOperationalState(storage.state,p.next,{username:"proar-ia",displayName:"ProAR IA",can:permission=>permission==="os.editar"});
  const revision=Number(storage.state._revision),payload={...validated,_revision:revision+1,_companyId:companyId,_updatedAt:new Date().toISOString()};
  const [current,latestSettings]=await Promise.all([readChat(companyId,phone,channel),chatSettings(companyId)]);
  if(!current||current.revision!==chat.revision||latestSettings.revision!==settings.revision||!await validPilot(current,latestSettings)||!autonomousAllowed(latestSettings,current,eventId,account,Date.now(),channel??"principal")||!sameAutonomousOffer(confirmedOffer(current,eventId,account),offer))throw Error("Atendimento ou configuração alterado.");
  if(channel){const finalChat=await readChat(companyId,phone,channel);if(!finalChat||finalChat.revision!==current.revision||!sameAutonomousOffer(confirmedOffer(finalChat,eventId,account),offer))throw Error("Atendimento mudou antes da gravação.");}
  const result=storage.db.url===PRIMARY_DATABASE_URL
   ?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(companyId,payload,storage.state))
   :await (async()=>{const r=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});if(!r.ok)throw Error("Gravação não confirmada.");const rows=await r.json();return Array.isArray(rows)&&rows.length===1?rows[0]?.payload:null;})();
  if(!result)continue;
  const saved=Array.isArray(result.serviceOrders)?persistedAutonomousBooking(result.serviceOrders,offer):null;
  if(!saved)throw Error("Gravação sem confirmação.");
  return String(saved.id);
 }
 throw Error("Agenda alterada. Confira o cadastro antes de repetir.");
}
