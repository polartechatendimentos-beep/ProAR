import {createHash} from "node:crypto";
import type {ActionState} from "./chatdesk-actions.ts";
import {actionPhone} from "./chatdesk-actions.ts";
import type {ChatConversation,LocalChatSettings,ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {clearVerifiedAutomaticEchoHold} from "./chatdesk-automatic-hold.ts";
import {completeChatSend} from "./chatdesk-delivery.ts";
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase();
const exactPhone=(value:unknown)=>{try{return actionPhone(value);}catch{return "";}};
const recent=(at:unknown,now:number,window:number)=>typeof at==="string"&&Number.isFinite(Date.parse(at))&&Date.parse(at)<=now&&Date.parse(at)>=now-window;
const safeId=(id:unknown):id is string=>typeof id==="string"&&/^[#A-Za-z0-9][A-Za-z0-9-]{0,95}$/.test(id);
export type ServiceStatusNotice={id:string;sourceId:string;legacySourceId?:string;orderId:string;kind:"on_way"|"parts"|"late"|"completed";text:string;origin:WhatsAppOrigin;eventAt:string};
/** Only staff-enabled consent on the exact saved OS, active customer, original
 * account, fresh factual event and no pending human reply. No timeline notes
 * or guessed ETA, price, diagnosis, reason, invoice or payment are exposed. */
export function planServiceStatusNotice(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,origin:WhatsAppOrigin,now=new Date()):ServiceStatusNotice|null{
 const time=now.getTime(),activated=Date.parse(settings.botActivatedAt||"");
 if(!Number.isFinite(time)||!Number.isFinite(activated)||settings.companyId!==chat.companyId||!settings.botEnabled||!settings.autonomous?.enabled||!settings.autonomous.serviceStatusNotifyEnabled||settings.botTestPhone!==chat.phone||!settings.botTestPhone||!safeId(chat.orderId)||chat.optOut||chat.assignee||chat.botPaused||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,time)||!crmConversationOrigin(chat,origin)||chat.messages.length>=1499)return null;
 const latest=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");
 if(!latest||latest.direction!=="out"||latest.status!=="accepted"||!latest.providerMessageId||latest.deliveryStatus==="failed"||latest.hiddenLocally||latest.editedAt||!Number.isFinite(Date.parse(latest.at))||Date.parse(latest.at)<activated)return null;
 const customer=matchInboundCustomer(state.customers,chat.phone),orders=state.serviceOrders.filter(r=>r.id===chat.orderId),o=orders[0];
 if(customer.status!=="found"||orders.length!==1||!o||o.customerId!==customer.customerId||o.whatsappConsent!==true||o.whatsappOptOut===true||o.whatsappUpdatesEnabled!==true||o.whatsappStatusUpdatesEnabled!==true||exactPhone(o.whatsappPhone)!==chat.phone)return null;
 const owner=state.customers.find(c=>c.id===customer.customerId);if(!owner||owner.whatsappOptOut===true)return null;
 if(o.autonomousOriginChannel&&(o.autonomousOriginChannel!==origin.channel||o.autonomousOriginAccount!==origin.accountNumber||o.autonomousOriginInstance!==origin.instance))return null;
 const status=norm(o.status),timeline=Array.isArray(o.timeline)?o.timeline.filter(e=>e&&typeof e==="object") as Record<string,unknown>[]:[],event=timeline.at(-1);
 const transition=event&&safeId(event.id)&&timeline.filter(e=>e.id===event.id).length===1&&norm(event.status)===status&&norm(event.previousStatus)!==status&&event.whatsappQueued===true&&recent(event.createdAt,time,24*3600000)?event:null;
 let kind:ServiceStatusNotice["kind"],eventAt:string,detail:string,legacySourceId:string|undefined,key:string;
 if(status==="tecnico a caminho"&&!o.checkInAt&&!o.checkOutAt&&o.onTheWayNotice!==false&&recent(o.onTheWayAt,time,45*60000)){
  kind="on_way";eventAt=String(o.onTheWayAt);legacySourceId="on-the-way:"+o.id+":"+eventAt;key=eventAt;detail="O técnico consta a caminho do atendimento. Ainda não há previsão de chegada confirmada.";
 }else if(["aguardando peca","aguardando material"].includes(status)&&transition&&!o.checkOutAt){
  kind="parts";eventAt=String(transition.createdAt);key=String(transition.id);detail="O atendimento consta aguardando peça ou material. A equipe ainda precisa confirmar disponibilidade e prazo.";
 }else if(["concluida","concluido"].includes(status)&&recent(o.checkOutAt,time,24*3600000)&&typeof o.clientSignature==="string"&&o.clientSignature.trim()){
  kind="completed";eventAt=String(o.checkOutAt);key=eventAt;detail="O serviço consta concluído. Se precisar conferir algum detalhe do atendimento, responda por aqui.";
 }else if(["agendada","cliente confirmado","reagendada"].includes(status)&&!o.checkInAt&&!o.checkOutAt&&typeof o.date==="string"&&validAgendaDate(o.date)&&o.date===agendaToday(now)&&typeof o.time==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time)){
  const scheduled=Date.parse(o.date+"T"+o.time+":00-03:00");if(!Number.isFinite(scheduled)||time-scheduled<3600000||time-scheduled>4*3600000)return null;
  kind="late";eventAt=new Date(scheduled).toISOString();key=String(o.date)+":"+o.time;detail="O horário programado já passou e o início do atendimento ainda não consta registrado. A equipe precisa confirmar o motivo e a nova previsão.";
 }else return null;
 if(Date.parse(eventAt)<activated)return null;
 const hash=createHash("sha256").update(JSON.stringify([chat.companyId,o.id,kind,key])).digest("hex");
 const id="service-status:"+hash,sourceId=id;
 if(chat.messages.some(m=>m.id===id))return null;
 return {id,sourceId,...(legacySourceId?{legacySourceId}:{}),orderId:String(o.id),kind,text:"Atualização da OS "+o.id+": "+detail,origin,eventAt};
}
export function reserveServiceStatus(chat:ChatConversation,notice:ServiceStatusNotice,now=new Date()){
 if(chat.messages.some(m=>m.id===notice.id)||chat.orderId!==notice.orderId)return null;
 const row:ChatMessage={id:notice.id,origin:notice.origin,direction:"out",actor:"local-assistant",text:notice.text,at:now.toISOString(),status:"processing",assistantReplyKey:"proar-ia:service-status",assistantDisposition:"continue"};
 return {...chat,messages:[...chat.messages,row],updatedAt:row.at};
}
export function serviceStatusStillAllowed(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,notice:ServiceStatusNotice,now=new Date()){
 const row=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");
 if(row?.id!==notice.id||row.status!=="processing"||row.text!==notice.text||row.origin?.accountNumber!==notice.origin.accountNumber||row.origin?.channel!==notice.origin.channel||row.origin?.instance!==notice.origin.instance)return false;
 const candidate=planServiceStatusNotice(state,settings,{...chat,messages:chat.messages.filter(m=>m.id!==notice.id)},notice.origin,now);
 return Boolean(candidate&&candidate.id===notice.id&&candidate.text===notice.text);
}
export function completeServiceStatus(chat:ChatConversation,notice:ServiceStatusNotice,status:string,providerId?:string){
 const row=chat.messages.find(m=>m.id===notice.id&&m.direction==="out");
 if(!row||!["processing","dispatching"].includes(row.status||"")||row.text!==notice.text||row.origin?.accountNumber!==notice.origin.accountNumber||row.origin?.channel!==notice.origin.channel||row.origin?.instance!==notice.origin.instance||status==="accepted"&&!providerId)return null;
 const duplicates=providerId?chat.messages.filter(m=>m!==row&&(m.providerMessageId===providerId||m.id===providerId)):[];
 if(duplicates.some(m=>m.direction!=="out"||m.text!==row.text||m.origin?.accountNumber!==notice.origin.accountNumber||m.origin?.instance!==notice.origin.instance||m.origin?.channel!==notice.origin.channel))return null;
 const merged={...chat,messages:chat.messages.filter(m=>!duplicates.includes(m)).map(m=>m===row&&duplicates[0]?.deliveryStatus?{...m,deliveryStatus:duplicates[0].deliveryStatus}:m)};
 return clearVerifiedAutomaticEchoHold(chat,completeChatSend(merged,notice.id,status,providerId),notice.id,providerId,duplicates.length===1);
}
