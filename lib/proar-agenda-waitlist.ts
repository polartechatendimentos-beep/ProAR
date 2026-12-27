import {clearVerifiedAutomaticEchoHold} from "./chatdesk-automatic-hold.ts";
import {createHash} from "node:crypto";
import type {ChatConversation,ChatMessage,LocalChatSettings} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import {uniqueAppointmentCustomer,prepareDeskAction} from "./chatdesk-actions.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {autonomousServiceType} from "./proar-autonomous-config.ts";
import type {FieldServiceType} from "./field-service-competencies.ts";
import {contextualCatalog} from "./proar-attendance-commercial.ts";
import {autonomousRegionalSlots} from "./proar-autonomous-regional-slots.ts";
import {autonomousOrderNeedsReview,qualifiedAutonomousStaff,withinBusinessHours,offerAction,waitlistNotifyPhrase,sameAutonomousOffer,type AutonomousOffer} from "./proar-autonomous-plan.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
export type AgendaWaitlistRequest={customerId:string;serviceId:string;service:string;serviceType:FieldServiceType;date:string;time:string|null;duration:number;address:string;price:number;table:string;origin:WhatsAppOrigin;sourceEventId:string;notifyOnce?:true;expiresAt:number};
export type AgendaWaitlistCheck={status:"waiting"|"available"|"review"|"expired";checkedAt:string;date?:string;time?:string;employeeId?:string;reason:string};
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
/** No reservation. The result is internal evidence for a fresh offer; the
 * original explicit waitlist request does not authorize a booking or a price change. */
export function checkAgendaWaitlist(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,origin:WhatsAppOrigin,now=new Date()):AgendaWaitlistCheck|null{
 const task=chat.followUpTask,w=task?.agendaWaitlist,config=settings.autonomous,checkedAt=now.toISOString();
 if(!task||task.status!=="Pendente"||task.sourceRule!=="agenda-waitlist"||!w||settings.companyId!==chat.companyId||!settings.botEnabled||!settings.botTestPhone||settings.botTestPhone!==chat.phone||!config?.enabled||!config.bookingEnabled||!config.waitlistEnabled||chat.optOut||chat.stage==="Concluído"||chat.assignee||chat.botPaused||activeTechnicalChatOwner(chat,now.getTime())||!crmConversationOrigin(chat,origin)||w.origin.accountNumber!==origin.accountNumber||w.origin.instance!==origin.instance||w.origin.channel!==origin.channel||task.sourceKey!==w.sourceEventId)return null;
 if(!validAgendaDate(w.date)||!Number.isFinite(w.expiresAt)||w.expiresAt!==Date.parse(w.date+"T23:59:59-03:00")||w.expiresAt<=now.getTime())return {status:"expired",checkedAt,reason:"Período solicitado encerrado; não enviar oferta antiga."};
 const messages=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),last=messages.at(-1),source=messages.at(-2);
 if(!source||source.direction!=="in"||source.id!==w.sourceEventId||source.hiddenLocally||source.editedAt||!last||last.id!=="local:"+w.sourceEventId||last.direction!=="out"||last.actor!=="local-assistant"||last.assistantReplyKey!=="proar-ia:waitlist"||last.status!=="accepted"||!last.providerMessageId||!["delivered","read"].includes(last.deliveryStatus||"")||last.hiddenLocally||last.editedAt)return {status:"review",checkedAt,reason:"Conversa mudou ou o pedido de espera não foi confirmado."};
 const c=uniqueAppointmentCustomer(state.customers,chat.phone),rows=(state.moduleRecords.Serviços||[]).filter(r=>r.id===w.serviceId),type=autonomousServiceType(config,w.serviceId);
 if(!c||c.id!==w.customerId||c.financialStatus==="Bloqueado"||c.billingBlocked===true||!/^ativ[oa]$/i.test(clean(c.status))||clean(c.address)!==w.address||autonomousOrderNeedsReview(state,c,chat.phone)||rows.length!==1||!/^ativ[oa]$/i.test(clean(rows[0].status))||Number(rows[0].estimatedMinutes)!==w.duration||!type||type!==w.serviceType||config.table!==w.table)return {status:"review",checkedAt,reason:"Cadastro, OS anterior, serviço ou condições mudaram."};
 const price=contextualCatalog(state,w.serviceId,1,config.table,["Serviços"],false);
 if(price.length!==1||price[0].id!==w.serviceId||price[0].name!==w.service||price[0].unitPrice!==w.price||config.table!=="Padrão"&&price[0].priceRule!=="Tabela "+config.table)return {status:"review",checkedAt,reason:"Preço atual diferente; confira nova proposta."};
 const staff=qualifiedAutonomousStaff(state.moduleRecords["Funcionários"]||[],type);
 for(const slot of autonomousRegionalSlots(state,settings.companyId,c,w.address,staff,type,w.date,w.time,now,w.duration)){
  if(!withinBusinessHours(settings,slot.date,slot.time,w.duration)||w.time&&slot.time!==w.time)continue;
  return {status:"available",checkedAt,date:slot.date,time:slot.time,employeeId:slot.employeeId,reason:"Horário encontrado na agenda atual. Ainda não reservado."};
 }
 return {status:"waiting",checkedAt,reason:"Nenhum encaixe confirmado no período solicitado."};
}
export function recordAgendaWaitlistCheck(chat:ChatConversation,check:AgendaWaitlistCheck){
 const task=chat.followUpTask,w=task?.agendaWaitlist;if(!task||!w||task.status!=="Pendente"||!Number.isFinite(Date.parse(check.checkedAt)))return null;
 const prior=task.waitlistCheck,same=prior?.status===check.status&&prior.date===check.date&&prior.time===check.time&&prior.employeeId===check.employeeId&&prior.reason===check.reason;
 if(same&&Date.parse(check.checkedAt)-Date.parse(prior.checkedAt)<14*60_000)return null;
 const note=check.status==="available"?"Encaixe encontrado para "+w.service+" em "+check.date?.split("-").reverse().join("/")+" às "+check.time+". Confira a agenda e confirme com o cliente; não reservado.":check.status==="waiting"?"Lista de espera • "+w.service+" • "+w.date+" • Nenhuma vaga confirmada.":check.reason;
 const id="waitlist-check:"+createHash("sha256").update(JSON.stringify([task.id,check.status,check.date,check.time,check.employeeId])).digest("hex").slice(0,32);
 const event=check.status!=="waiting"&&!same&&!chat.messages.some(m=>m.id===id)&&chat.messages.length<1500?{id,direction:"event" as const,actor:"ProAR IA",at:check.checkedAt,text:note}:null;
 return {...chat,followUpTask:{...task,waitlistCheck:check,note:note.slice(0,300),dueAt:check.status==="available"&&!same?check.checkedAt:task.dueAt},messages:event?[...chat.messages,event]:chat.messages};
}

/** Consent is a separate explicit phrase, bound to the accepted original
 * exchange. No promotion, no second notice, no reservation or ERP mutation. */
export function planWaitlistOffer(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,origin:WhatsAppOrigin,now=new Date()){
 const task=chat.followUpTask,w=task?.agendaWaitlist;
 if(!task||!w?.notifyOnce||task.waitlistOfferId||chat.autonomousOffer||!settings.autonomous?.waitlistNotifyEnabled||!origin.accountNumber||chat.messages.length>=1499||!settings.botActivatedAt||!Number.isFinite(Date.parse(settings.botActivatedAt)))return null;
 const consent=chat.messages.find(m=>m.id===w.sourceEventId&&m.direction==="in");
 const ordered=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),prompt=ordered.at(-3),ack=ordered.at(-1);
 if(!consent||consent.text.trim().toUpperCase()!==waitlistNotifyPhrase||consent.hiddenLocally||consent.editedAt||consent.mediaKind||!Number.isFinite(Date.parse(consent.at))||Date.parse(consent.at)<=Date.parse(settings.botActivatedAt)||!prompt||prompt.direction!=="out"||prompt.actor!=="local-assistant"||prompt.assistantReplyKey!=="proar-ia:no-slot"||prompt.status!=="accepted"||!prompt.providerMessageId||!prompt.text.includes(waitlistNotifyPhrase)||prompt.hiddenLocally||prompt.editedAt||!ack?.text.includes("autorizou um único aviso"))return null;
 const slot=checkAgendaWaitlist(state,settings,chat,origin,now);if(slot?.status!=="available"||!slot.date||!slot.time||!slot.employeeId)return null;
 const h=createHash("sha256").update(JSON.stringify([chat.companyId,chat.phone,origin,task.id,slot.date,slot.time,slot.employeeId])).digest("hex");
 const id=[h.slice(0,8),h.slice(8,12),"4"+h.slice(13,16),"8"+h.slice(17,20),h.slice(20,32)].join("-");
 const replyMessageId="waitlist-offer:"+task.id;
 const offer:AutonomousOffer={...(chat.channelId?{channel:chat.channelId}:{}),id,replyMessageId,sourceEventId:w.sourceEventId,accountNumber:origin.accountNumber,instance:origin.instance,customerId:w.customerId,serviceId:w.serviceId,service:w.service,serviceType:w.serviceType,date:slot.date,time:slot.time,employeeId:slot.employeeId,duration:w.duration,address:w.address,price:w.price,table:w.table,expiresAt:Math.min(w.expiresAt,now.getTime()+20*60_000)};
 if(offer.expiresAt<=now.getTime()+60_000)return null;
 try{prepareDeskAction(state,offerAction(offer),id,now);}catch{return null;}
 const text="Surgiu uma vaga para "+w.service+" em "+slot.date.split("-").reverse().join("/")+" às "+slot.time+". Valor: "+w.price.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+". Local: "+w.address+". Ainda não está reservado. Funciona para você? Responda CONFIRMO O AGENDAMENTO se estiver tudo certo. Vou conferir a agenda novamente; a oferta vence em até 20 minutos.";
 return {offer,text,slot};
}
export type WaitlistOfferPlan=NonNullable<ReturnType<typeof planWaitlistOffer>>;
export function reserveWaitlistOffer(chat:ChatConversation,plan:WaitlistOfferPlan,origin:WhatsAppOrigin,now=new Date()){
 const task=chat.followUpTask,offer=plan.offer;if(!task||task.waitlistOfferId||task.status!=="Pendente"||chat.autonomousOffer||chat.messages.some(m=>m.id===offer.replyMessageId)||offer.replyMessageId!=="waitlist-offer:"+task.id)return null;
 const checked=recordAgendaWaitlistCheck(chat,plan.slot)||chat,at=now.toISOString();
 const row:ChatMessage={id:offer.replyMessageId,direction:"out",actor:"local-assistant",origin,at,text:plan.text,assistantReplyKey:"proar-ia:offer",assistantDisposition:"continue",status:"processing"};
 return {...checked,autonomousOffer:offer,updatedAt:at,followUpTask:{...checked.followUpTask!,waitlistOfferId:offer.replyMessageId},messages:[...checked.messages,row]};
}
/** Rebuild the pre-reservation inputs, requiring the exact pending row and
 * no newly received or sent message, then recompute from current ERP. */
export function waitlistOfferStillAllowed(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,plan:WaitlistOfferPlan,origin:WhatsAppOrigin,now=new Date()){
 const task=chat.followUpTask,offer=plan.offer,id=offer.replyMessageId;
 if(!task||!id||task.waitlistOfferId!==id||task.waitlistOfferOutcome||!sameAutonomousOffer(chat.autonomousOffer,offer)||offer.expiresAt<=now.getTime())return false;
 const row=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");
 if(!row||row.id!==id||row.status!=="processing"||row.text!==plan.text||row.actor!=="local-assistant"||row.origin?.channel!==origin.channel||row.origin.instance!==origin.instance||row.origin.accountNumber!==origin.accountNumber)return false;
 const base={...chat,followUpTask:{...task},messages:chat.messages.filter(m=>m.id!==id)};delete base.autonomousOffer;delete base.followUpTask.waitlistOfferId;
 const next=planWaitlistOffer(state,settings,base,origin,now);
 return Boolean(next&&next.text===plan.text&&sameAutonomousOffer({...next.offer,expiresAt:offer.expiresAt},offer));
}
export function finishWaitlistOffer(chat:ChatConversation,plan:WaitlistOfferPlan,origin:WhatsAppOrigin,outcome:"accepted"|"unknown"|"blocked",providerId:string|undefined,now=new Date()){
 const task=chat.followUpTask,id=plan.offer.replyMessageId,row=chat.messages.find(m=>m.id===id);
 if(!task||task.waitlistOfferId!==id||task.waitlistOfferOutcome||!row||row.direction!=="out"||row.text!==plan.text||!["processing","dispatching"].includes(row.status||"")||row.origin?.channel!==origin.channel||row.origin.instance!==origin.instance||row.origin.accountNumber!==origin.accountNumber||outcome==="accepted"&&!providerId)return null;
 const duplicates=outcome==="accepted"?chat.messages.filter(m=>m.id!==id&&(m.id===providerId||m.providerMessageId===providerId)):[];
 if(duplicates.some(m=>m.direction!=="out"||m.text!==row.text||m.origin?.channel!==origin.channel||m.origin.instance!==origin.instance||m.origin.accountNumber!==origin.accountNumber))return null;
 const at=now.toISOString(),accepted=outcome==="accepted";
 const next:ChatConversation={...chat,updatedAt:at,followUpTask:{...task,waitlistOfferOutcome:outcome,...(accepted?{status:"Concluída" as const,completedAt:at,completedBy:"system-cron"}:{}),note:accepted?"Aviso único de vaga aceito pelo WhatsApp; aguardar confirmação do cliente.":outcome==="blocked"?"Aviso de vaga bloqueado. Confira a solicitação sem reenviar.":"Envio sem confirmação. Confira o WhatsApp original; não reenviar automaticamente."},messages:chat.messages.filter(m=>!duplicates.includes(m)).map(m=>m.id===id?{...m,status:accepted?"accepted":outcome==="blocked"?"blocked-context":"unknown",...(accepted?{providerMessageId:providerId,...(duplicates[0]?.deliveryStatus?{deliveryStatus:duplicates[0].deliveryStatus}:{})}:{})}:m)};
 return clearVerifiedAutomaticEchoHold(chat,next,id!,accepted?providerId:undefined,duplicates.length===1,now.getTime());
}
