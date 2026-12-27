import {createHash} from "node:crypto";
import type {ActionState} from "./chatdesk-actions.ts";
import {actionPhone,appointmentSource,parseAppointmentReply} from "./chatdesk-actions.ts";
import type {ChatConversation,LocalChatSettings,ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {crmConversationOrigin,crmSourceMessage} from "./proar-crm-evidence.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {validAgendaDate,agendaToday} from "./agenda-calendar.ts";
import {withinBusinessHours} from "./proar-autonomous-plan.ts";
import {clearVerifiedAutomaticEchoHold} from "./chatdesk-automatic-hold.ts";
import {completeChatSend} from "./chatdesk-delivery.ts";
type Plan={id:string;sourceId:string;orderId:string;origin:WhatsAppOrigin;text:string;sourceAt:string};
const phone=(v:unknown)=>{try{return actionPhone(v);}catch{return "";}};
const toTime=(now:Date)=>new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
export function planAppointmentReminder(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,origin:WhatsAppOrigin,now=new Date()):Plan|null{
 const ms=now.getTime(),activated=Date.parse(settings.botActivatedAt||"");
 if(!Number.isFinite(activated)||!settings.botEnabled||!settings.autonomous?.enabled||!settings.autonomous.appointmentReminderPilotEnabled||!settings.botTestPhone||settings.botTestPhone!==chat.phone||settings.companyId!==chat.companyId||chat.optOut||chat.assignee||chat.botPaused||chat.assistantHandoffAt||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,ms)||!crmConversationOrigin(chat,origin)||chat.messages.length>=1499||!withinBusinessHours(settings,agendaToday(now),toTime(now),1))return null;
 const input=chat.messages.findLast(m=>m.direction==="in"),last=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");
 if(!input||!crmSourceMessage(chat,input,origin)||!Number.isFinite(Date.parse(input.at))||Date.parse(input.at)<=activated||ms-Date.parse(input.at)>=24*3600000||Date.parse(input.at)>ms||!last||last.direction!=="out"||last.status!=="accepted"||!last.providerMessageId||last.deliveryStatus==="failed"||last.hiddenLocally||last.editedAt||chat.messages.some(m=>m.direction==="out"&&["processing","dispatching","unknown","duplicate"].includes(m.status||"")))return null;
 const match=matchInboundCustomer(state.customers,chat.phone),records=state.serviceOrders.filter(o=>o.id===chat.orderId),o=records[0];
 if(match.status!=="found"||records.length!==1||!o||typeof o.id!=="string"||!parseAppointmentReply("CONFIRMAR "+o.id)||o.customerId!==match.customerId||o.whatsappConsent!==true||o.whatsappOptOut===true||o.whatsappUpdatesEnabled!==true||o.whatsappAppointmentReminderEnabled!==true||phone(o.whatsappPhone)!==chat.phone||!["Agendada","Reagendada"].includes(String(o.status))||!["Pendente",undefined,null,""].includes(o.appointmentConfirmation as string|undefined|null)||o.checkInAt||o.checkOutAt||o.startedAt||!validAgendaDate(String(o.date))||! /^([01]\d|2[0-3]):[0-5]\d$/.test(String(o.time))||typeof o.appointmentReminderHours!=="number"||!Number.isInteger(o.appointmentReminderHours)||o.appointmentReminderHours<1||o.appointmentReminderHours>48||o.autonomousOriginChannel&&(o.autonomousOriginChannel!==origin.channel||o.autonomousOriginAccount!==origin.accountNumber||o.autonomousOriginInstance!==origin.instance))return null;
 const customer=state.customers.find(c=>c.id===match.customerId);if(!customer||customer.whatsappOptOut===true)return null;
 const slot=Date.parse(o.date+"T"+o.time+":00-03:00"),due=slot-o.appointmentReminderHours*3600000;
 if(slot<=ms||due>ms||ms-due>2*3600000)return null;
 const sourceId=appointmentSource(o),id="appointment-reminder:"+createHash("sha256").update(JSON.stringify([chat.companyId,sourceId])).digest("hex");
 if(chat.messages.some(m=>m.id===id))return null;
 return {id,sourceId,orderId:o.id,origin,sourceAt:input.at,text:"Lembrete da OS "+o.id+": seu atendimento consta agendado para "+String(o.date).split("-").reverse().join("/")+" às "+o.time+". Podemos confirmar sua presença? Responda CONFIRMAR "+o.id+" ou REAGENDAR "+o.id+". Se não quiser receber avisos, responda SAIR."};
}
export function reserveAppointmentReminder(chat:ChatConversation,p:Plan,now=new Date()){
 if(chat.messages.some(m=>m.id===p.id))return null;
 const row:ChatMessage={id:p.id,origin:p.origin,direction:"out",actor:"local-assistant",text:p.text,at:now.toISOString(),status:"processing",assistantReplyKey:"proar-ia:appointment-reminder",assistantDisposition:"continue"};
 return {...chat,updatedAt:row.at,messages:[...chat.messages,row]};
}
export function appointmentReminderStillAllowed(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,p:Plan,now=new Date()){
 const row=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");
 if(row?.id!==p.id||row.status!=="processing"||row.text!==p.text||row.origin?.channel!==p.origin.channel||row.origin.instance!==p.origin.instance||row.origin.accountNumber!==p.origin.accountNumber)return false;
 const checked=planAppointmentReminder(state,settings,{...chat,messages:chat.messages.filter(m=>m.id!==p.id)},p.origin,now);
 return Boolean(checked&&checked.id===p.id&&checked.sourceId===p.sourceId&&checked.text===p.text);
}
export function finishAppointmentReminder(chat:ChatConversation,p:Plan,status:string,providerId?:string){
 const row=chat.messages.find(m=>m.id===p.id&&m.direction==="out");
 if(!row||!["processing","dispatching"].includes(row.status||"")||row.text!==p.text||row.origin?.instance!==p.origin.instance||row.origin?.accountNumber!==p.origin.accountNumber||row.origin?.channel!==p.origin.channel||status==="accepted"&&!providerId)return null;
 const echoes=providerId?chat.messages.filter(m=>m!==row&&(m.id===providerId||m.providerMessageId===providerId)):[];
 if(echoes.some(m=>m.direction!=="out"||m.text!==row.text||m.origin?.instance!==p.origin.instance||m.origin?.accountNumber!==p.origin.accountNumber||m.origin?.channel!==p.origin.channel))return null;
 return clearVerifiedAutomaticEchoHold(chat,completeChatSend({...chat,messages:chat.messages.filter(m=>!echoes.includes(m)).map(m=>m===row&&echoes[0]?.deliveryStatus?{...m,deliveryStatus:echoes[0].deliveryStatus}:m)},p.id,status,providerId),p.id,providerId,echoes.length===1);
}
