import {createHash} from "node:crypto";
import type {ChatConversation,LocalChatSettings} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import {uniqueAppointmentCustomer} from "./chatdesk-actions.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {autonomousServiceType} from "./proar-autonomous-config.ts";
import type {FieldServiceType} from "./field-service-competencies.ts";
import {contextualCatalog} from "./proar-attendance-commercial.ts";
import {autonomousRegionalSlots} from "./proar-autonomous-regional-slots.ts";
import {autonomousOrderNeedsReview,qualifiedAutonomousStaff,withinBusinessHours} from "./proar-autonomous-plan.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
export type AgendaWaitlistRequest={customerId:string;serviceId:string;service:string;serviceType:FieldServiceType;date:string;time:string|null;duration:number;address:string;price:number;table:string;origin:WhatsAppOrigin;sourceEventId:string;expiresAt:number};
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
