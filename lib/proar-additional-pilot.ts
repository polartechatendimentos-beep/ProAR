import {chatSettings,readChat,changeChat} from "./chatdesk-store";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import {pinnedChannelPilot} from "./whatsapp-channel-profile";
import {additionalChannel} from "./whatsapp-channel-identity";
import {hasLegacyWhatsAppHistory,originMatchesChat,verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {canReplyToNewInbound} from "./chatdesk-events";
import {localTriage,pilotReplyPlan,updateServiceIntake,businessHoursNotice} from "./chatdesk-local";
import {configuredChatGreeting,configuredChatDepartment,companyProfileFaq} from "./chatdesk-company-profile";
import {authorizeAutomaticDelivery,markAutomaticReplyBlocked} from "./chatdesk-automatic-hold";
import {completeChatSend} from "./chatdesk-delivery";
import {dispatchVerifiedEvolutionJob} from "./evolution-jobs";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state";
import {isTechnicalRecipient} from "./proar-technical-recipients";
import {notifyTechnicalHandoff} from "./proar-technical-transfer-store";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import {autonomousAllowed,autonomousConfirmationKind,confirmedOffer,planAutonomousReply,persistedAutonomousBooking,type AutonomousPlan,type AutonomousOffer} from "./proar-autonomous-plan";
import {loadAutonomousState,commitAutonomousBooking} from "./proar-autonomous-store";
import {isMarketingRefusal} from "./chatdesk-marketing-consent";
/** Controlled pilot only: explicitly confirmed bookings, no broadcast and no fallback
 * sender. Only the existing tenant test recipient and verified fresh text. */
export async function replyOnAdditionalPilot(companyId:string,phone:string,eventId:string,origin:WhatsAppOrigin,appointmentHandled?:boolean){
 if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||origin.channel==="principal"||!origin.accountNumber||phone===origin.accountNumber)return;
 const channel=additionalChannel(origin.channel),config=extraEvolutionConfig(companyId,channel);
 if(!config)return;
 const [settings,profile,live]=await Promise.all([chatSettings(companyId),readChannelProfile(companyId,channel),verifiedWhatsAppOrigin(config,channel)]);
 if(settings.companyId!==companyId||live.instance!==origin.instance||live.accountNumber!==origin.accountNumber||isTechnicalRecipient(settings.profile,phone)||await isWhatsAppContactBlocked(companyId,phone))return;
 const activation=Math.max(Date.parse(settings.botActivatedAt||""),Date.parse(profile.assistantPilot?.activatedAt||""));
 if(!Number.isFinite(activation))return;
 const effectiveSettings={...settings,botActivatedAt:new Date(activation).toISOString(),autonomous:settings.autonomous?{...settings.autonomous,selfServiceEnabled:process.env.PROAR_SELF_SERVICE_ENABLED==="true"&&settings.autonomous.selfServiceEnabled===true}:undefined};
 const botId="local:"+eventId,eligible=(chat:Awaited<ReturnType<typeof readChat>>)=>{
  if(!chat||chat.companyId!==companyId||chat.phone!==phone||chat.channelId!==channel||chat.assignee||chat.optOut||chat.botPaused||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,Date.now())||!originMatchesChat(chat,origin)||hasLegacyWhatsAppHistory(chat)||chat.messages.some(m=>m.id===botId||m.direction==="out"&&m.actor==="local-assistant"&&["processing","dispatching","unknown","duplicate"].includes(m.status||""))||chat.messages.length>=1499)return false;
  const m=chat.messages.findLast(m=>m.direction==="in");
  // New human replies on the phone itself must not be followed by automation.
  if(!m||m.id!==eventId||chat.messages.at(-1)?.direction==="out"||m.mediaKind||m.hiddenLocally||m.editedAt||isMarketingRefusal(m.text)||!pinnedChannelPilot(profile,origin,settings,phone,m.at,true)||!canReplyToNewInbound({activatedAt:profile.assistantPilot!.activatedAt,eventAt:m.at,testPhone:settings.botTestPhone,phone,text:m.text,acceptNewTurns:true}))return false;
  return true;
 };
 let dynamicPlan:AutonomousPlan|null=null,dynamicRevision:number|undefined,dynamicOrder:string|undefined,bookedOffer:AutonomousOffer|undefined,plannedChatRevision:number|undefined;
 const initial=await readChat(companyId,phone,channel);
 if(!initial||!eligible(initial))return;
 const riskOrComplaint=(c:typeof initial)=>c.messages.filter(m=>m.direction==="in"&&Date.parse(m.at)>=Date.now()-120000).some(m=>{const t=localTriage(m.text);return t.urgent||t.complaint;});
 const input=initial.messages.findLast(m=>m.direction==="in")!;
 if(appointmentHandled===undefined&&settings.autonomous?.enabled&&!riskOrComplaint(initial)&&autonomousAllowed(effectiveSettings,initial,eventId,origin.accountNumber,Date.now(),channel)){
  const confirmation=autonomousConfirmationKind(input.text);
  if(confirmation==="code"||confirmation==="natural"&&initial.autonomousOffer){
   try{
    const offer=confirmedOffer(initial,eventId,origin.accountNumber);
    if(!offer||offer.channel!==channel)throw Error("Oferta não confirmada.");
    dynamicOrder=await commitAutonomousBooking(companyId,phone,eventId,origin.accountNumber,offer,profile.revision);
    bookedOffer=offer;
    // Preserve the confirmed ERP event separately, even if a new human claim
    // wins before the customer reply. Never repeat an ambiguous booking.
    await changeChat(companyId,phone,c=>{
     if(!c||!originMatchesChat(c,origin)||c.messages.some(m=>m.id==="proar-ia-booking:"+offer.id))return null;
     return {...c,orderId:c.orderId||dynamicOrder,messages:[...c.messages,{id:"proar-ia-booking:"+offer.id,direction:"event",actor:"ProAR IA",origin,at:new Date().toISOString(),text:"Agendamento confirmado no ERP: "+dynamicOrder}]};
    },channel);
    dynamicPlan={key:"proar-ia:booked",reply:(offer.kind==="reschedule"?"Combinado! Sua visita foi reagendada na mesma OS para ":"Combinado! Sua visita ficou marcada para ")+offer.date.split("-").reverse().join("/")+" às "+offer.time+". Ordem de serviço "+dynamicOrder+". Obrigado!",first:false,handoff:false};
   }catch{dynamicPlan={key:"proar-ia:booking-review",reply:"Ainda não consegui confirmar o horário. Vou pedir à equipe que confira a agenda antes de marcar.",first:false,handoff:true};}
  }else{
   try{const storage=await loadAutonomousState(companyId);dynamicPlan=planAutonomousReply(storage.state,effectiveSettings,initial,eventId,origin.accountNumber,new Date(),channel);dynamicRevision=storage.state._revision;plannedChatRevision=initial.revision;}catch{/* use only safe local reply */}
  }
 }
 const reserved=await changeChat(companyId,phone,current=>{
  if(!current||!eligible(current))return null;
  const event=current.messages.findLast(m=>m.direction==="in")!,next=structuredClone(current),at=new Date().toISOString();
  const recentRisk=current.messages.filter(m=>m.direction==="in"&&Date.parse(m.at)>=Date.now()-120000).some(m=>localTriage(m.text).urgent);
  const complaint=current.messages.filter(m=>m.direction==="in"&&Date.parse(m.at)>=Date.now()-120000).some(m=>localTriage(m.text).complaint);
  const triage=localTriage(event.text);
  next.intake=updateServiceIntake(next.intake,next.messages,eventId);
  const plan=recentRisk?{key:"urgent",reply:"Por segurança, interrompa o uso do equipamento. Se for seguro, desligue o disjuntor e aguarde a avaliação da equipe técnica.",handoff:true,first:false}:complaint?{key:"complaint",reply:"Entendi. Vou encaminhar sua solicitação à nossa equipe para dar continuidade.",handoff:true,first:false}:appointmentHandled!==undefined?{key:"agenda:confirmacao",reply:appointmentHandled?"Sua resposta sobre o agendamento foi registrada no ProAR. Se pediu reagendamento, a equipe ainda precisa confirmar o novo horário.":"Ainda não consegui confirmar a resposta deste agendamento. Vou pedir à equipe que confira.",handoff:!appointmentHandled,first:false}:dynamicPlan&&autonomousAllowed(effectiveSettings,current,eventId,origin.accountNumber!,Date.now(),channel)&&(plannedChatRevision===undefined||current.revision===plannedChatRevision)?dynamicPlan:pilotReplyPlan(next.messages,eventId,profile.assistantPilot!.activatedAt,Date.now(),false,false,next.intake,settings.profile?.tone);
  if(!plan)return null;
  const faq=appointmentHandled===undefined&&plan!==dynamicPlan&&!plan.handoff&&!triage.urgent&&!triage.complaint&&!plan.key.startsWith("tecnico:dialogo:")?companyProfileFaq(settings.profile,event.text):null;
  const chosen=faq?{...plan,...faq}:plan;
  next.sector=configuredChatDepartment(settings.profile,triage.sector==="Geral"?next.sector:triage.sector);
  if(plan===dynamicPlan&&dynamicPlan){
   if(["proar-ia:self-return","proar-ia:self-warranty"].includes(dynamicPlan.key))next.sector=configuredChatDepartment(settings.profile,"Técnico");else if(/^proar-ia:self-(?:payment|finance|fiscal)/.test(dynamicPlan.key))next.sector=configuredChatDepartment(settings.profile,"Financeiro");
   if(dynamicPlan.followUpTask){if(next.followUpTask?.status==="Pendente")return null;next.followUpTask=dynamicPlan.followUpTask;}
   if(dynamicPlan.waitlistTask){if(next.followUpTask?.status==="Pendente")return null;next.followUpTask=dynamicPlan.waitlistTask;}
   if(dynamicPlan.offer)next.autonomousOffer=dynamicPlan.offer;
   else if(["proar-ia:booked","proar-ia:booking-review","proar-ia:no-slot"].includes(dynamicPlan.key)){delete next.autonomousOffer;if(dynamicOrder&&!next.orderId)next.orderId=dynamicOrder;}
  }
  if(chosen.handoff){next.botPaused=true;next.assistantHandoffAt=at;}
  const intro=chosen.first&&!next.messages.some(m=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.origin?.accountNumber===origin.accountNumber&&Date.now()-Date.parse(m.at)<86400000)?configuredChatGreeting(settings.profile,settings.companyName)+"\n":"";
  const notice=!recentRisk&&!complaint?businessHoursNotice(settings.businessHours,new Date(at),settings.serviceLevel?.calendar):null;
  const showNotice=notice&&!next.messages.some(m=>m.hoursNoticeFor===notice.key);
  next.messages.push({id:botId,direction:"out",origin,actor:"local-assistant",text:intro+(showNotice?notice.text+"\n\n":"")+chosen.reply,at,status:"processing",assistantReplyKey:chosen.key,assistantDisposition:chosen.handoff?"handoff":"continue",...(showNotice?{hoursNoticeFor:notice.key}:{}),...(plan===dynamicPlan&&dynamicPlan?.alternatives?{autonomousAlternatives:dynamicPlan.alternatives}:{})});
  next.updatedAt=at;return next;
 },channel);
 const message=reserved.chat?.messages.find(m=>m.id===botId);
 if(!reserved.changed||!message)return;
 let status="unknown",providerMessageId:string|undefined;
 try{
  const result=await dispatchVerifiedEvolutionJob(companyId,"additional-pilot:"+eventId+":"+phone,origin,phone,message.text,async()=>{
   const [latest,channelProfile,active]=await Promise.all([chatSettings(companyId),readChannelProfile(companyId,channel),verifiedWhatsAppOrigin(config,channel)]);
   if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true"||latest.companyId!==companyId||latest.revision!==settings.revision||channelProfile.revision!==profile.revision||active.accountNumber!==origin.accountNumber||active.instance!==origin.instance||await isWhatsAppContactBlocked(companyId,phone))return false;
   if(message.assistantReplyKey?.startsWith("proar-ia:")){
    if(message.assistantReplyKey.startsWith("proar-ia:self-")&&process.env.PROAR_SELF_SERVICE_ENABLED!=="true")return false;
    if(!latest.autonomous?.enabled)return false;
    if(bookedOffer&&persistedAutonomousBooking((await loadAutonomousState(companyId)).state.serviceOrders,bookedOffer)?.id!==dynamicOrder)return false;
    if(dynamicRevision!==undefined&&(await loadAutonomousState(companyId)).state._revision!==dynamicRevision)return false;
   }
   return (await changeChat(companyId,phone,c=>c&&originMatchesChat(c,active)&&!hasLegacyWhatsAppHistory(c)&&!activeTechnicalChatOwner(c,Date.now())&&c.messages.findLast(m=>m.direction==="in")?.id===eventId&&(!message.assistantReplyKey?.startsWith("proar-ia:self-")||c.revision===reserved.chat?.revision)&&pinnedChannelPilot(channelProfile,active,latest,phone,c.messages.findLast(m=>m.direction==="in")!.at,true)&&!c.messages.slice(c.messages.findIndex(m=>m.id===botId)+1).some(m=>m.direction==="out")?authorizeAutomaticDelivery(c,botId,message.assistantDisposition==="handoff"?message.at:undefined):null,channel)).changed;
  });
  status=result.status;if(result.status==="accepted"&&"messageId" in result&&typeof result.messageId==="string"&&result.messageId)providerMessageId=result.messageId;else if(status==="accepted")status="unknown";
 }catch{/* No retries of an uncertain send. */}
 await changeChat(companyId,phone,c=>{
  if(!c||!originMatchesChat(c,origin))return null;
  const result=status==="blocked-context"||status==="blocked-optout"?(markAutomaticReplyBlocked(c,botId,status)??completeChatSend(c,botId,status,providerMessageId)):completeChatSend(c,botId,status,providerMessageId);
  if(!result||!providerMessageId)return result;
  const echo=result.messages.find(m=>m.id!==botId&&m.direction==="out"&&m.providerMessageId===providerMessageId);
  if(echo&&echo.origin?.accountNumber===origin.accountNumber&&echo.origin?.instance===origin.instance&&echo.origin?.channel===channel){
   result.messages=result.messages.filter(m=>m!==echo).map(m=>m.id===botId?{...m,deliveryStatus:echo.deliveryStatus||m.deliveryStatus}:m);
   const hold=c.assistantEchoHold;
   if(status==="accepted"&&hold?.providerId===providerMessageId&&hold.botId===botId&&hold.revision===c.revision&&!c.assignee&&c.botPaused&&!c.optOut&&!c.assistantHandoffAt&&!activeTechnicalChatOwner(c,Date.now())&&c.stage!=="Concluído"){
    result.botPaused=false;delete result.assistantEchoHold;
   }
  }
  return result;
 },channel);
 if(status==="accepted"&&message.assistantDisposition==="handoff")await notifyTechnicalHandoff(companyId,phone,botId,origin);
}
