import {customerNeedsPromptAttention,equipmentPurchaseRequest} from "./chatdesk-conversation-quality.ts";
import {createHash} from "node:crypto";
import {commercialSeed,contextualCatalog} from "./proar-attendance-commercial.ts";
import {localTriage,type ChatConversation,type ChatMessage,type ChatFollowUpTask,type LocalChatSettings} from "./chatdesk-local.ts";
import {verifiedContextEvent} from "./proar-attendance-system-context.ts";
import {parseQuickSchedule} from "./quick-schedule-local.ts";
import {autonomousRegionalSlots} from "./proar-autonomous-regional-slots.ts";
import {agendaToday,shiftAgendaDate,validAgendaDate} from "./agenda-calendar.ts";
import {actionPhone,uniqueAppointmentCustomer,prepareDeskAction,type ActionState} from "./chatdesk-actions.ts";
import {autonomousServiceType,type AutonomousConfig} from "./proar-autonomous-config.ts";
import {technicianCompetencyCandidates,type FieldServiceType} from "./field-service-competencies.ts";
import {planVerifiedSelfService} from "./proar-verified-self-service.ts";
import {commercialPaymentQuotes,commercialPaymentLabel} from "./proar-commercial-payment-policy.ts";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";
type Row=Record<string,unknown>;
const scopedOfferParts=(chat:ChatConversation,origin:ChatMessage["origin"])=>chat.channelId?[chat.channelId,origin?.instance]:[];
const bookingOriginMatches=(order:Row,channel:InboxWhatsAppChannel,account:string,instance:string)=>channel==="principal"?(!order.autonomousOriginChannel||order.autonomousOriginChannel==="principal"):(order.autonomousOriginChannel===channel&&order.autonomousOriginAccount===account&&order.autonomousOriginInstance===instance);
/** Confirm the declared capability against every employee record so duplicate
 * aliases cannot pass by filtering the roster before validation. */
export function qualifiedAutonomousStaff(staff:Row[],serviceType:FieldServiceType){
 const profiles=staff.map(row=>({id:typeof row.id==="string"?row.id:"",name:typeof row.name==="string"?row.name:"",status:/^ativ[oa]$/i.test(String(row.status??"").trim())?"Ativo":String(row.status??""),serviceCompetencies:row.serviceCompetencies}));
 const eligible=new Set(technicianCompetencyCandidates(profiles,serviceType).eligible);
 return staff.filter(row=>typeof row.name==="string"&&eligible.has(row.name.trim())&&/^ativ[oa]$/i.test(String(row.status??"").trim()));
}
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
// Use exact terminal states: "Não concluída" or custom status labels never
// authorize another booking. An uncertain legacy link is a review, not identity.
const terminal=(r:Row)=>/^(?:cancelad[oa]|concluid[oa]|finalizad[oa]|encerrad[oa]|faturad[oa])$/.test(norm(r.status));
const canonicalPhone=(v:unknown)=>{try{return actionPhone(v);}catch{return "";}};
export function autonomousOrderNeedsReview(state:ActionState,customer:Row,phone:string){
 const names=new Set([customer.name,customer.legalName,customer.tradeName].map(norm).filter(Boolean));
 const phones=new Set([phone,customer.phone,customer.whatsapp].map(canonicalPhone).filter(Boolean));
 const ids=new Map<unknown,number>();for(const o of state.serviceOrders)ids.set(o.id,(ids.get(o.id)??0)+1);
 return state.serviceOrders.some(o=>{
  const exactLink=o.customerId===customer.id;
  const phoneMatch=phones.has(canonicalPhone(o.whatsappPhone));
  const linkedElsewhere=typeof o.customerId==="string"&&o.customerId.trim()&&state.customers.filter(c=>c.id===o.customerId).length===1;
  const legacyAlias=!linkedElsewhere&&names.has(norm(o.client));
  if(!exactLink&&!phoneMatch&&!legacyAlias)return false;
  // An inconsistent or duplicated identifier must be checked even if marked closed.
  if(typeof o.id!=="string"||!o.id.trim()||o.id!==o.id.trim()||ids.get(o.id)!==1)return true;
  return !terminal(o);
 });
}
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
function uuid(seed:string){const h=createHash("sha256").update(seed).digest("hex");return [h.slice(0,8),h.slice(8,12),"4"+h.slice(13,16),"8"+h.slice(17,20),h.slice(20,32)].join("-");}
export type AutonomousOffer={channel?:InboxWhatsAppChannel;id:string;sourceEventId:string;replyMessageId?:string;accountNumber:string;instance:string;customerId:string;serviceId:string;service:string;date:string;time:string;employeeId:string;duration:number;address:string;price:number;table:string;expiresAt:number;serviceType?:FieldServiceType;kind?:"reschedule";orderId?:string;previousScheduleFingerprint?:string;oldDate?:string;oldTime?:string};
export type AutonomousAlternative={date:string;time:string};
export type AutonomousPlan={key:string;reply:string;first:boolean;handoff:boolean;offer?:AutonomousOffer;alternatives?:AutonomousAlternative[];waitlistTask?:ChatFollowUpTask;followUpTask?:ChatFollowUpTask};
export function autonomousAllowed(settings:LocalChatSettings,chat:ChatConversation,eventId:string,accountNumber:string,now:number,channel:InboxWhatsAppChannel="principal"){
 const a=settings.autonomous;
 return Boolean(a?.enabled&&settings.botEnabled&&settings.botActivatedAt&&(!settings.botTestPhone||settings.botTestPhone===chat.phone)&&!chat.assignee&&!chat.botPaused&&!chat.optOut&&(chat.channelId??"principal")===channel&&verifiedContextEvent(chat,settings.companyId,channel,accountNumber,eventId)&&chat.messages.some(m=>m.id===eventId&&m.direction==="in"&&Date.parse(m.at)>=Date.parse(settings.botActivatedAt!)&&now-Date.parse(m.at)<15*60_000&&Date.parse(m.at)<=now+60_000));
}
/** Full, explicit catalog title: use equality, not substring. A broad request
 * remains ambiguous when overlapping services exist, even if only one is authorized. */
function explicitServiceTitle(text:string){
 const folded=text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
 const price=folded.match(/^(?:(?:qual\s+(?:e\s+)?(?:o\s+)?(?:valor|preco))|quanto\s+custa|(?:valor|preco|orcamento|cotacao))(?:\s+(?:de|da|do|para|pela|pelo))?\s+(.+)$/);
 if(price)return norm(price[1]);
 const schedule=folded.match(/^(?:agendar|agende|marcar|marque)\s+(.+?)\s+(?:dia|para\s+o\s+dia)\s+(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})(?:\s|$)/);
 return schedule?norm(schedule[1]):"";
}
function sameService(state:ActionState,config:AutonomousConfig,text:string){
 const seed=commercialSeed("valor "+text);
 const all=state.moduleRecords.Serviços??[],title=explicitServiceTitle(text);
 const named=title?all.filter(r=>norm(r.name)===title):[];
 if(named.length>1)return null;
 const exact=named.length===1?named[0]:null;
 if(!seed.query&&!exact)return null;
 // Do not substitute a similar or allowed service for a specifically named,
 // but unapproved/unavailable catalog title. Validate its price and status below.
 const found=contextualCatalog(state,exact?String(exact.name):seed.query,Number(seed.quantity),config.table,["Serviços"],false)
   .filter(r=>!exact||r.id===exact.id&&norm(r.name)===title);
 if(found.length!==1||!config.serviceIds.includes(found[0].id)||found[0].unitPrice===null||found[0].total===null||config.table!=="Padrão"&&found[0].priceRule!==("Tabela "+config.table))return null;
 const selected=found[0],row=all.filter(r=>r.id===selected.id);
 if(/instala|higieniza/.test(seed.query)&&!/[0-9]/.test(seed.query)&&!norm(text).includes(norm(selected.name))&&norm(selected.name)!==norm(seed.query))return null;
 return row.length===1&&/^ativ[oa]$/.test(norm(row[0].status))&&selected.unitPrice!<=10_000_000&&Math.abs(Math.round(selected.unitPrice!*100)-selected.unitPrice!*100)<1e-6?{selected,row:row[0]}:null;
}
export function withinBusinessHours(settings:LocalChatSettings,date:string,time:string,duration:number){
 const day=new Date(date+"T12:00:00Z").getUTCDay(),window=settings.businessHours?.find(r=>r.day===day);
 const mins=(s:string)=>/^\d{2}:\d{2}$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
 return Boolean(window&&mins(time)>=mins(window.opens)&&mins(time)+duration<=mins(window.closes));
}
// Reuse only a short, uninterrupted sequence of acknowledged autonomous turns.
const continuationKeys=new Set(["proar-ia:price","proar-ia:schedule-info","proar-ia:agenda-date","proar-ia:no-slot"]);
const explicitIntent=(q:string)=>/\b(?:agendar|agende|marcar|marque|horario disponivel|preco|valor|quanto|orcamento|cotacao)\b/.test(q);
function contextFragment(text:string,address:string,now:Date){
 const q=norm(text);
 // Exact address supplied by the customer, never expose the address found in the ERP.
 if(address&&norm(address).length>=10&&(q===norm(address)||q==="endereco "+norm(address)))return {address:true,date:null,time:null};
 if(/^(?:sim quero |quero |pode |vamos )?(?:agendar|marcar)$/.test(q))return {address:false,date:null,time:null};
 // Do not infer dates from arbitrary text, phone numbers, amounts, or a new subject.
 const v=text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
 if(!/^(?:(?:pode ser|prefiro|para|dia|na|no)\s+)*(?:(?:hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: que vem)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})(?:\s+(?:as\s+)?\d{1,2}(?::\d{2}|h\d{0,2})?)?[.!?]?$|^(?:as\s+)?\d{1,2}(?::\d{2}|h\d{0,2})[.!?]?$/.test(v))return null;
 try{const parsed=parseQuickSchedule(text,now);if(parsed.uncertainDate||!parsed.fields.appointment.date&&!parsed.fields.appointment.time)return null;return {address:false,date:parsed.fields.appointment.date,time:parsed.fields.appointment.time};}catch{return null;}
}
/** Numbered choice selects a candidate only: it is never a booking confirmation.
 * Read exact structured alternatives from a verified, accepted bot turn. */
function alternativeChoice(message:ChatMessage,previous:ChatMessage|undefined){
 const q=norm(message.text);
 const number=/^(?:opcao )?([12])$/.exec(q)?.[1]??(/^(?:a )?primeira(?: opcao)?$/.test(q)?"1":/^(?:a )?segunda opcao$/.test(q)?"2":null);
 if(!number||!previous||previous.direction!=="out"||previous.actor!=="local-assistant"||previous.assistantReplyKey!=="proar-ia:no-slot"||previous.status!=="accepted"||!previous.providerMessageId||previous.deliveryStatus==="failed"||previous.hiddenLocally||previous.editedAt||!message.origin?.accountNumber||previous.origin?.channel!==message.origin.channel||previous.origin.instance!==message.origin.instance||previous.origin.accountNumber!==message.origin.accountNumber||message.replyToId&&message.replyToId!==previous.id&&message.replyToId!==previous.providerMessageId)return null;
 const delay=Date.parse(message.at)-Date.parse(previous.at),options=previous.autonomousAlternatives;
 if(!Number.isFinite(delay)||delay<0||delay>20*60_000||!Array.isArray(options)||options.length<1||options.length>2||options.some(a=>!validAgendaDate(a.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)))return null;
 const choice=options[Number(number)-1];if(!choice)return null;
 return {address:false,date:choice.date,time:choice.time};
}
const waitlistPhrase="QUERO ENTRAR NA LISTA DE ESPERA";
export const waitlistNotifyPhrase="QUERO ENTRAR NA LISTA DE ESPERA E RECEBER UM AVISO";
function waitlistChoice(chat:ChatConversation,event:ChatMessage,enabled:boolean){
 if(!enabled||![norm(waitlistPhrase),norm(waitlistNotifyPhrase)].includes(norm(event.text)))return false;
 const visible=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),previous=visible.at(-2);
 return Boolean(visible.at(-1)?.id===event.id&&previous?.direction==="out"&&previous.actor==="local-assistant"&&previous.assistantReplyKey==="proar-ia:no-slot"&&previous.status==="accepted"&&previous.providerMessageId&&previous.deliveryStatus!=="failed"&&!previous.hiddenLocally&&!previous.editedAt&&previous.text.includes(norm(event.text)===norm(waitlistNotifyPhrase)?waitlistNotifyPhrase:waitlistPhrase)&&previous.origin?.accountNumber===event.origin?.accountNumber&&previous.origin?.instance===event.origin?.instance&&previous.origin?.channel===event.origin?.channel&&(!event.replyToId||event.replyToId===previous.id||event.replyToId===previous.providerMessageId));
}
function recoverScheduleContext(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,eventId:string,accountNumber:string,now:Date,waitlist=false){
 if(!settings.autonomous?.bookingEnabled)return null;
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone),address=clean(customer?.address);
 const visible=chat.messages.filter(m=>m.direction==="in"||m.direction==="out").slice(-15);
 const current=visible.at(-1);
 if(!current||current.id!==eventId||current.direction!=="in"||!current.origin)return null;
 const currentFragment=waitlist?{address:false,date:null,time:null}:alternativeChoice(current,visible.at(-2))??contextFragment(current.text,address,now);
 if(!currentFragment)return null;
 const origin=current.origin,valid=(m:typeof current)=>!m.hiddenLocally&&!m.editedAt&&!m.mediaKind&&m.origin?.channel===(chat.channelId??"principal")&&m.origin.instance===origin.instance&&m.origin.accountNumber===accountNumber&&Number.isFinite(Date.parse(m.at))&&Date.parse(m.at)>=Date.parse(settings.botActivatedAt!)&&now.getTime()-Date.parse(m.at)<=20*60_000&&Date.parse(m.at)<=now.getTime()+60_000;
 if(!valid(current))return null;
 const fragments=[currentFragment];
 // Walk inbound/reply pairs backwards. A failed send or human/new topic breaks continuity.
 for(let i=visible.length-2;i>=1;i-=2){
  const sent=visible[i],inbound=visible[i-1];
  if(!valid(sent)||!valid(inbound)||sent.direction!=="out"||sent.actor!=="local-assistant"||sent.status!=="accepted"||sent.deliveryStatus==="failed"||!continuationKeys.has(sent.assistantReplyKey||"")||inbound.direction!=="in"||sent.id!=="local:"+inbound.id||Date.parse(inbound.at)>Date.parse(sent.at)||Date.parse(sent.at)>Date.parse(visible[i+1].at))return null;
  const fragment=alternativeChoice(inbound,visible[i-2])??contextFragment(inbound.text,address,new Date(inbound.at));
  if(fragment){fragments.unshift(fragment);continue;}
  const q=norm(inbound.text),triage=localTriage(inbound.text);
  if(!explicitIntent(q)||triage.urgent||triage.optOut||/\b(?:nao|cancelar|reagendar|boleto|pix|cobranca|contrato|licitacao|atendente|humano)\b/.test(q))return null;
  const found=sameService(state,settings.autonomous,inbound.text);
  if(!found||found.selected.quantity!==1)return null;
  let date:string|null=null,time:string|null=null;
  try{const p=parseQuickSchedule(inbound.text,new Date(inbound.at));if(p.uncertainDate)return null;date=p.fields.appointment.date;time=p.fields.appointment.time;}catch{return null;}
  let addressConfirmed=Boolean(address&&norm(address).length>=10&&q.includes(norm(address)));
  // New requested date supersedes a previous one. Never carry a time onto
  // another date unless stated in the same or a later customer message.
  for(const f of fragments){if(f.address)addressConfirmed=true;if(f.date&&f.date!==date){date=f.date;time=f.time;}else if(f.time)time=f.time;}
  return {found,addressConfirmed,date,time};
 }
 return null;
}
/** Reschedule pilot only for an existing, explicitly identified, unstarted
 * ProAR IA booking. No new service, price, address or customer is inferred. */
const scheduleFingerprint=(o:Row)=>createHash("sha256").update(JSON.stringify([o.id,o.customerId,o.service,o.serviceType,o.address,o.date,o.time,o.techId,o.employeeId,o.estimatedDurationMinutes,o.durationMinutes,o.status,o.appointmentConfirmation,o.appointmentScheduleRevision,o.total,o.autonomousQuotedPrice,o.autonomousPriceTable,o.autonomousOfferId,o.catalogItems,o.startedAt,o.checkInAt,o.checkOutAt])).digest("hex");
function existingRescheduleOrder(state:ActionState,customer:Row,id:string,now:Date){
 const matches=state.serviceOrders.filter(r=>typeof r.id==="string"&&r.id.toUpperCase()===id.toUpperCase());
 if(matches.length!==1)return null;
 const o=matches[0],start=Date.parse(String(o.date)+"T"+String(o.time)+":00-03:00");
 if(o.customerId!==customer.id||o.source!=="ProAR IA"||typeof o.autonomousOfferId!=="string"||!o.autonomousOfferId||!["Agendada","Reagendada","Cliente confirmado"].includes(String(o.status))||o.startedAt||o.checkInAt||o.checkOutAt||!validAgendaDate(String(o.date??""))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(o.time??""))||!Number.isFinite(start)||start<=now.getTime()||typeof o.total!=="number"||!Number.isFinite(o.total)||o.total<=0||o.total!==o.autonomousQuotedPrice||clean(o.address)!==clean(customer.address)||!clean(o.address))return null;
 return o;
}
function rescheduleServiceId(o:Row){
 const items=Array.isArray(o.catalogItems)?o.catalogItems:[];
 return items.length===1&&items[0]?.kind==="Serviço"&&items[0]?.quantity===1&&typeof items[0]?.id==="string"?items[0].id:"";
}
function planAutonomousReschedule(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,event:ChatMessage,accountNumber:string,now:Date):AutonomousPlan|null{
 const config=settings.autonomous!;
 if(!config.rescheduleEnabled||!config.bookingEnabled||!/^reagendar\b/i.test(event.text.trim()))return null;
 const review=(reply:string):AutonomousPlan=>({key:"proar-ia:reschedule-review",reply,first:false,handoff:true});
 const request=/^REAGENDAR\s+(#?OS-[A-Z0-9-]{1,90})\s*\|\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s*\|\s*([01]\d|2[0-3]):([0-5]\d)\s*\|\s*(.{10,500})$/i.exec(event.text.trim());
 if(!request)return null; // Existing human handoff / appointment-reply flow remains available.
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 if(!customer||state.customers.filter(c=>c.id===customer.id).length!==1||!/^ativ[oa]$/.test(norm(customer.status))||customer.financialStatus==="Bloqueado"||customer.billingBlocked===true||norm(request[5])!==norm(customer.address))return review("Preciso conferir o cadastro e o endereço antes de confirmar a alteração.");
 if(chat.orderId&&chat.orderId.toUpperCase()!==request[1].toUpperCase())return review("Vou conferir qual atendimento deve ser reagendado com a equipe.");
 const order=existingRescheduleOrder(state,customer,request[1],now);
 if(!order||!bookingOriginMatches(order,chat.channelId??"principal",accountNumber,event.origin!.instance))return review("Preciso que a equipe confira a ordem de serviço antes de alterar o horário.");
 const serviceId=rescheduleServiceId(order),serviceType=autonomousServiceType(config,serviceId),duration=Number(order.estimatedDurationMinutes);
 if(!serviceType||order.serviceType!==serviceType||order.autonomousPriceTable!==config.table||!Number.isInteger(duration)||duration<15||duration>480)return review("Preciso verificar os dados técnicos e as condições do atendimento antes de alterar o horário.");
 const date=request[2].includes("/")?request[2].split("/").reverse().join("-"):request[2],time=request[3]+":"+request[4];
 if(!validAgendaDate(date)||date===order.date&&time===order.time)return review("Escolha uma nova data e horário válidos para essa mesma visita.");
 const staff=qualifiedAutonomousStaff(state.moduleRecords["Funcionários"]??[],serviceType);
 const withoutOrder={...state,serviceOrders:state.serviceOrders.filter(o=>o.id!==order.id)};
 const slots=autonomousRegionalSlots(withoutOrder,settings.companyId,customer,clean(order.address),staff,serviceType,date,time,now,duration);
 if(!withinBusinessHours(settings,date,time,duration)||!slots.length)return review("Não encontrei disponibilidade confirmada nesse horário. A equipe pode conferir outras opções sem criar outra OS.");
 const slot=slots[0],id=uuid(JSON.stringify([settings.companyId,accountNumber,chat.phone,event.id,order.id,date,time,slot.employeeId,...scopedOfferParts(chat,event.origin)]));
 const offer:AutonomousOffer={...(chat.channelId?{channel:chat.channelId}:{}),kind:"reschedule",id,sourceEventId:event.id,accountNumber,instance:event.origin!.instance,customerId:String(customer.id),serviceId,service:String(order.service),serviceType,date,time,employeeId:slot.employeeId,duration,address:clean(order.address),price:Number(order.total),table:config.table,orderId:String(order.id),oldDate:String(order.date),oldTime:String(order.time),previousScheduleFingerprint:scheduleFingerprint(order),expiresAt:now.getTime()+20*60_000};
 try{prepareDeskAction(state,offerAction(offer),id,now);}catch{return review("Não consegui validar a alteração da mesma OS. A equipe vai conferir.");}
 const label=(d:string)=>d.split("-").reverse().join("/");
 return {key:"proar-ia:offer",first:false,handoff:false,offer,reply:"Posso alterar a OS "+offer.orderId+" ("+offer.service+") de "+label(offer.oldDate!)+" às "+offer.oldTime+" para "+label(date)+" às "+time+", no endereço informado: "+offer.address+". O serviço e o valor permanecem os mesmos. O horário anterior continua válido por enquanto. Responda CONFIRMO O REAGENDAMENTO para eu conferir novamente e alterar a mesma OS. Oferta válida por 20 minutos."};
}
function prepareRescheduledBooking(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,offer:AutonomousOffer,customer:Row,now:Date){
 const config=settings.autonomous!;
 if(!config.rescheduleEnabled||!offer.orderId||!offer.previousScheduleFingerprint||chat.orderId&&chat.orderId.toUpperCase()!==offer.orderId.toUpperCase())throw Error("Reagendamento não autorizado.");
 const proof=persistedAutonomousBooking(state.serviceOrders,offer);
 if(proof)return {next:state,record:proof,replay:true,summary:"Reagendamento já registrado."};
 const order=existingRescheduleOrder(state,customer,offer.orderId,now);
 if(!order||!bookingOriginMatches(order,offer.channel??"principal",offer.accountNumber,offer.instance)||scheduleFingerprint(order)!==offer.previousScheduleFingerprint||rescheduleServiceId(order)!==offer.serviceId||order.service!==offer.service||order.total!==offer.price||order.date!==offer.oldDate||order.time!==offer.oldTime||clean(order.address)!==offer.address)throw Error("A OS original mudou. Confira com a equipe.");
 const serviceType=autonomousServiceType(config,offer.serviceId);
 if(!serviceType||serviceType!==offer.serviceType||order.serviceType!==serviceType)throw Error("Competência exigida pelo serviço mudou.");
 const staff=qualifiedAutonomousStaff(state.moduleRecords["Funcionários"]??[],serviceType),withoutOrder={...state,serviceOrders:state.serviceOrders.filter(o=>o.id!==order.id)};
 if(!withinBusinessHours(settings,offer.date,offer.time,offer.duration)||!autonomousRegionalSlots(withoutOrder,settings.companyId,customer,offer.address,staff,serviceType,offer.date,offer.time,now,offer.duration).some(s=>s.time===offer.time&&s.employeeId===offer.employeeId))throw Error("Horário ou competência não está mais disponível.");
 const p=prepareDeskAction(state,offerAction(offer),offer.id,now);
 if(p.record.id!==offer.orderId||p.next.serviceOrders.length!==state.serviceOrders.length)throw Error("Reagendamento não preservou a OS original.");
 Object.assign(p.record,{status:"Cliente confirmado",appointmentConfirmation:"Confirmado",appointmentConfirmedAt:now.toISOString(),appointmentReplyMessageId:chat.messages.findLast(m=>m.direction==="in")?.id,autonomousRescheduleOfferId:offer.id,autonomousRescheduleSourceEventId:offer.sourceEventId,changeReason:"Reagendamento confirmado pelo cliente na mesma OS"});
 return p;
}
/** Installments are calculated from a delivered, adjacent ProAR price quote
 * and the current approved price table, not from a number or rate in chat. */
function planAutonomousInstallments(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,event:ChatMessage,now:Date):AutonomousPlan|null{
 const q=norm(event.text);
 if(!settings.botTestPhone||settings.botTestPhone!==chat.phone||!settings.autonomous?.selfServiceEnabled||! /\b(?:parcel[aeiou][a-z]*|divide|dividir|quantas vezes|cartao de credito|\d{1,2}\s*x)\b/.test(q)||/\b(?:nao quero|nao pode|cancelar|estorno|reembolso|desconto|ja paguei|parcelas atrasadas)\b/.test(q))return null;
 const review={key:"proar-ia:self-installments-review",reply:"Vou conferir o orçamento e as condições vigentes antes de te passar o valor das parcelas.",first:false,handoff:true};
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),source=turns.at(-3),sent=turns.at(-2),origin=event.origin;
 const valid=(m:ChatMessage|undefined)=>Boolean(m&&origin?.accountNumber&&m.origin?.accountNumber===origin.accountNumber&&m.origin?.channel===origin.channel&&m.origin?.instance===origin.instance&&!m.mediaKind&&!m.hiddenLocally&&!m.editedAt&&Number.isFinite(Date.parse(m.at))&&now.getTime()-Date.parse(m.at)>=0&&now.getTime()-Date.parse(m.at)<=20*60000);
 if(turns.at(-1)?.id!==event.id||!source||!sent||!valid(event)||!valid(source)||!valid(sent)||source.direction!=="in"||sent.direction!=="out"||sent.actor!=="local-assistant"||sent.assistantReplyKey!=="proar-ia:price"||sent.id!=="local:"+source.id||sent.status!=="accepted"||!sent.providerMessageId||!["delivered","read"].includes(sent.deliveryStatus||"")||Date.parse(source.at)>Date.parse(sent.at)||Date.parse(sent.at)>Date.parse(event.at)||event.replyToId&&event.replyToId!==sent.id&&event.replyToId!==sent.providerMessageId)return review;
 const config=settings.autonomous,found=sameService(state,config,source.text);
 if(!found||found.selected.total===null||found.selected.unitPrice===null)return review;
 const selected=found.selected;
 const original=selected.name+" fica em "+money(selected.unitPrice!)+" por "+selected.unit+(selected.quantity!==1?". Para "+selected.quantity+" unidades, fica "+money(selected.total!):"")+". O valor depende da confirmação das condições do local e dos materiais.";
 if(!sent.text.includes(original))return review;
 try{
  const options=commercialPaymentQuotes(Math.round(selected.total!*100),config.table,settings.profile?.commercialPaymentPolicies).filter(p=>p.method==="Cartão de crédito"&&p.installments>1);
  const requested=q.match(/\b(\d{1,2})\s*(?:x|vezes|parcelas)\b/),choice=requested?options.find(p=>p.installments===Number(requested[1])):options.sort((a,b)=>b.installments-a.installments)[0];
  if(!choice)return review;
  return {key:"proar-ia:self-installments",reply:commercialPaymentLabel(choice)+". Condição cadastrada para a cotação atual; materiais extras e serviço final precisam de conferência. Nenhum pagamento foi realizado.",first:false,handoff:false};
 }catch{return review;}
}
export function planAutonomousReply(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,eventId:string,accountNumber:string,now=new Date(),channel:InboxWhatsAppChannel="principal"):AutonomousPlan|null{
 if(!autonomousAllowed(settings,chat,eventId,accountNumber,now.getTime(),channel))return null;
 const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in")!,triage=localTriage(event.text),config=settings.autonomous!;
 if(triage.complaint||customerNeedsPromptAttention(event.text)||equipmentPurchaseRequest(event.text))return null;
 if(!triage.urgent&&!triage.optOut&&!event.mediaKind){const self=planVerifiedSelfService(state,settings,chat,event,now);if(self)return self;}
 if(!triage.urgent&&!triage.optOut&&!event.mediaKind){const installments=planAutonomousInstallments(state,settings,chat,event,now);if(installments)return installments;}
 if(!triage.urgent&&!triage.optOut&&!event.mediaKind){const reschedule=planAutonomousReschedule(state,settings,chat,event,accountNumber,now);if(reschedule)return reschedule;}
 if(triage.urgent||triage.optOut||event.mediaKind||/\b(?:boleto|pix|nota fiscal|cobranca|licitacao|contrato)\b/.test(norm(event.text))||/falar com|atendente|humano|reagendar|cancelar/.test(norm(event.text)))return null;
 const q=norm(event.text),directSchedule=/\b(?:agendar|agende|marcar|marque|horario disponivel)\b/.test(q),pricing=/\b(?:preco|valor|quanto|orcamento|cotacao)\b/.test(q);
 const waiting=waitlistChoice(chat,event,config.waitlistEnabled===true);
 const notifyOnce=waiting&&config.waitlistNotifyEnabled===true&&settings.botTestPhone===chat.phone&&norm(event.text)===norm(waitlistNotifyPhrase);
 const context=!pricing?recoverScheduleContext(state,settings,chat,eventId,accountNumber,now,waiting):null;
 const scheduling=directSchedule||Boolean(context);
 if(!scheduling&&!pricing||/\bnao (?:quero|preciso|vou|pode|agende|marque)\b/.test(q))return null;
 const found=context?.found??sameService(state,config,event.text),first=!chat.messages.some(m=>m.direction==="out"&&m.actor==="local-assistant");
 if(!found)return {key:"proar-ia:review",reply:"Para te passar o valor certinho, você sabe o tipo e a capacidade do aparelho?",first,handoff:false};
 const {selected,row}=found;
 const quote=selected.name+" fica em "+money(selected.unitPrice!)+" por "+selected.unit+(selected.quantity!==1?". Para "+selected.quantity+" unidades, fica "+money(selected.total!):"")+". O valor depende da confirmação das condições do local e dos materiais.";
 if(!scheduling||!config.bookingEnabled)return {key:"proar-ia:price",reply:quote+(scheduling?" Preciso conferir a agenda com a equipe antes de marcar.": " Quer marcar? Me diga o dia que prefere."),first,handoff:scheduling};
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone),address=clean(customer?.address),duration=Number(row.estimatedMinutes);
 if(!customer||state.customers.filter(c=>c.id===customer.id).length!==1||norm(customer.status)!=="ativo"&&norm(customer.status)!=="ativa"||customer.financialStatus==="Bloqueado"||customer.billingBlocked===true||!address||norm(address).length<10||!Number.isInteger(duration)||duration<15||duration>480||selected.quantity!==1)return {key:"proar-ia:schedule-info",reply:quote+" Preciso que a equipe confira os dados do atendimento para marcar a visita.",first,handoff:true};
 if(autonomousOrderNeedsReview(state,customer,chat.phone))return {key:"proar-ia:existing",reply:"Vou pedir à equipe para conferir o seu atendimento antes de marcar outra visita.",first,handoff:true};
 let date:string|null,time:string|null;
 try{const fields=context??parseQuickSchedule(event.text,now).fields.appointment;date=fields.date;time=fields.time;}catch{return {key:"proar-ia:agenda-review",reply:"Vamos conferir os dados e a data com a equipe antes de marcar.",first,handoff:true};}
 const addressConfirmed=context?.addressConfirmed??norm(event.text).includes(norm(address));
 if(!addressConfirmed)return {key:"proar-ia:schedule-info",reply:(context?"":quote+" ")+"Pode me passar o endereço completo da visita?",first,handoff:false};
 if(!date)return {key:"proar-ia:agenda-date",reply:(context?"":quote+" ")+"Qual dia você prefere para o atendimento?",first,handoff:false};
 const serviceType=autonomousServiceType(config,selected.id);
 if(!serviceType)return {key:"proar-ia:competency-review",reply:"Preciso conferir a equipe técnica adequada para este serviço antes de oferecer um horário.",first,handoff:true};
 const staff=qualifiedAutonomousStaff(state.moduleRecords["Funcionários"]??[],serviceType);
 const buildOffer=(slot:{date:string;time:string;tech:string}):AutonomousOffer|null=>{
  const employees=staff.filter(r=>r.name===slot.tech&&/^ativ[oa]$/.test(norm(r.status))&&r.id);
  if(employees.length!==1||!withinBusinessHours(settings,slot.date,slot.time,duration))return null;
  const id=uuid(JSON.stringify([settings.companyId,accountNumber,chat.phone,eventId,slot.date,slot.time,employees[0].id,...scopedOfferParts(chat,event.origin)]));
  const offer:AutonomousOffer={...(chat.channelId?{channel:chat.channelId}:{}),id,sourceEventId:eventId,accountNumber,instance:event.origin!.instance,customerId:String(customer.id),serviceId:selected.id,service:selected.name,date:slot.date,time:slot.time,employeeId:String(employees[0].id),serviceType,duration,address,price:selected.unitPrice!,table:config.table,expiresAt:now.getTime()+20*60_000};
  try{prepareDeskAction(state,offerAction(offer),id,now);}catch{return null;}
  return offer;
 };
 const label=(d:string,t:string)=>d.split("-").reverse().join("/")+" às "+t;
 for(const slot of autonomousRegionalSlots(state,settings.companyId,customer,address,staff,serviceType,date,time,now,duration)){
  const offer=buildOffer(slot);if(!offer)continue;
  return {key:"proar-ia:offer",first,handoff:false,offer,reply:quote+" Tenho uma opção para "+label(offer.date,offer.time)+". Local: "+address+". Ainda não está reservado. Funciona para você? Se estiver tudo certo, responda CONFIRMO O AGENDAMENTO. Vou conferir novamente a disponibilidade antes de marcar. Essa oferta vale por 20 minutos."};
 }
 if(waiting){
  const today=agendaToday(now),latest=shiftAgendaDate(today,30);
  if(!validAgendaDate(date)||date<today||date>latest||time&&Date.parse(date+"T"+time+":00-03:00")<=now.getTime())return {key:"proar-ia:agenda-review",reply:"Esse período não está mais disponível para lista de espera. Qual outra data funciona para você?",first,handoff:false};
  if(chat.followUpTask?.status==="Pendente")return {key:"proar-ia:waitlist-review",reply:"Já existe um retorno pendente neste atendimento. Vou deixar a equipe conferir seu pedido sem duplicar o registro.",first,handoff:true};
  const id=uuid(JSON.stringify([settings.companyId,accountNumber,chat.phone,event.id,"waitlist",...scopedOfferParts(chat,event.origin)]));
  const note=("Lista de espera • "+selected.name+" • "+date.split("-").reverse().join("/")+(time?" às "+time:" (qualquer horário)")+" • Conferir agenda e confirmar com o cliente; não é reserva.").slice(0,300);
  const waitlistTask:ChatFollowUpTask={id,dueAt:new Date(now.getTime()+5*60_000).toISOString(),note,ownerUsername:"team:"+chat.sector,ownerName:"Equipe "+chat.sector,createdAt:now.toISOString(),status:"Pendente",sourceKey:event.id,sourceRule:"agenda-waitlist",agendaWaitlist:{customerId:String(customer.id),serviceId:selected.id,service:selected.name,serviceType,date,time,duration,address,price:selected.unitPrice!,table:config.table,origin:{channel:chat.channelId??"principal",instance:event.origin!.instance,accountNumber},sourceEventId:event.id,...(notifyOnce?{notifyOnce:true}:{}),expiresAt:Date.parse(date+"T23:59:59-03:00")}};
  return {key:"proar-ia:waitlist",reply:notifyOnce?"Seu pedido de encaixe foi registrado. Se surgir uma vaga para esse período, você autorizou um único aviso por aqui. Ainda não há reserva; o horário deve ser confirmado antes de agendar.":"Seu pedido de encaixe foi registrado para a equipe conferir. Ainda não há horário reservado. Se houver uma opção, será preciso confirmar antes de agendar.",first,handoff:false,waitlistTask};
 }
 const waitlistHint=config.waitlistEnabled===true&&validAgendaDate(date)&&date>=agendaToday(now)&&date<=shiftAgendaDate(agendaToday(now),30)?" Se quiser entrar na lista de espera para o período solicitado, responda "+(config.waitlistNotifyEnabled===true&&settings.botTestPhone===chat.phone?waitlistNotifyPhrase+" (autoriza um único aviso se houver vaga)":waitlistPhrase)+".":"";
 // These are suggestions, not a reservation or a confirmable offer. A new
 // customer choice passes through the same live price/address/agenda checks.
 // Bounded search: requested day plus six days, at most two distinct slots.
 const alternatives:AutonomousAlternative[]=[];
 if(validAgendaDate(date))for(let day=0;day<=6&&alternatives.length<2;day++){
  const d=shiftAgendaDate(date,day);
  for(const candidate of autonomousRegionalSlots(state,settings.companyId,customer,address,staff,serviceType,d,null,now,duration)){
   if(d===date&&candidate.time===time||alternatives.some(a=>a.date===d&&a.time===candidate.time))continue;
   const verified=buildOffer(candidate);if(!verified)continue;
   alternatives.push({date:verified.date,time:verified.time});
   break;
  }
 }
 if(alternatives.length)return {key:"proar-ia:no-slot",alternatives,reply:"O horário solicitado não está disponível. Encontrei: "+alternatives.map((a,i)=>(i+1)+") "+label(a.date,a.time)).join(" • ")+". Nenhuma opção está reservada. Qual você prefere? Responda com o número da opção ou a data e horário."+waitlistHint,first,handoff:false};
 return {key:"proar-ia:no-slot",reply:"Não encontrei outro horário disponível nos próximos dias consultados. Teria uma data diferente que funcione para você?"+waitlistHint,first,handoff:false};
}
export function offerAction(o:AutonomousOffer){return o.kind==="reschedule"?{kind:"reschedule" as const,fields:[o.orderId??"",o.date,o.time,String(o.duration),o.employeeId]}:{kind:"schedule" as const,fields:[o.customerId,o.date,o.time,String(o.duration),o.employeeId,o.service,o.address]};}
/** Explicit acceptance only; bare "sim", emojis, questions, or alternative
 * dates are not authorizations. Existing UUID confirmations remain supported. */
export function autonomousConfirmationKind(text:string):"code"|"natural"|null{
 const value=text.normalize("NFC").trim().replace(/[.!]+$/,"").toLocaleLowerCase("pt-BR");
 if(/^confirmar agendamento\s+[a-f0-9-]{36}$/.test(value))return "code";
 if(/^(?:sim,?\s+)?(?:confirmo(?: o agendamento| o reagendamento| a visita)?|pode agendar|pode marcar|confirmar agendamento)$/.test(value))return "natural";
 return null;
}
export function confirmedOffer(chat:ChatConversation,eventId:string,accountNumber:string,now=new Date()){
 const offer=chat.autonomousOffer,channel=chat.channelId??"principal";
 const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in");
 if(!offer||(offer.channel??"principal")!==channel||!event||event.hiddenLocally||event.editedAt||event.mediaKind||offer.accountNumber!==accountNumber||event.origin?.instance!==offer.instance||offer.expiresAt<=now.getTime()||!verifiedContextEvent(chat,chat.companyId,channel,accountNumber,eventId)||chat.assignee||chat.botPaused)return null;
 const kind=autonomousConfirmationKind(event.text);
 if(!kind||kind==="code"&&event.text.trim().toUpperCase()!==("CONFIRMAR AGENDAMENTO "+offer.id).toUpperCase())return null;
 const sent=chat.messages.find(m=>m.id===(offer.replyMessageId??"local:"+offer.sourceEventId)&&m.assistantReplyKey==="proar-ia:offer"&&m.direction==="out"&&m.status==="accepted"&&m.deliveryStatus!=="failed");
 if(!sent||(offer.replyMessageId&&(!sent.providerMessageId||!chat.followUpTask?.agendaWaitlist?.notifyOnce||chat.followUpTask.waitlistOfferId!==offer.replyMessageId||chat.followUpTask.agendaWaitlist.sourceEventId!==offer.sourceEventId))||sent.hiddenLocally||sent.editedAt||sent.actor!=="local-assistant"||sent.origin?.channel!==channel||sent.origin.instance!==offer.instance||sent.origin.accountNumber!==accountNumber||!Number.isFinite(Date.parse(sent.at))||!Number.isFinite(Date.parse(event.at))||Date.parse(event.at)<Date.parse(sent.at)||Date.parse(event.at)>offer.expiresAt||Date.parse(event.at)>now.getTime()+60_000||chat.messages.slice(chat.messages.indexOf(sent)+1).some(m=>(m.direction==="in"||m.direction==="out")&&m.id!==event.id))return null;
 if(event.replyToId&&event.replyToId!==sent.id&&event.replyToId!==sent.providerMessageId)return null;
 if(kind==="natural"){
  // A natural answer must refer to the explicitly requested natural acceptance,
  // not to an older offer that required a code, or to a different phone/session.
  if(!sent.text.includes(offer.kind==="reschedule"?"CONFIRMO O REAGENDAMENTO":"CONFIRMO O AGENDAMENTO"))return null;
  if(offer.kind!=="reschedule"&&/reagendamento/i.test(event.text))return null;
  if(offer.kind==="reschedule"&&!/^(?:sim,?\s+)?confirmo(?: o reagendamento)?[.!]*$/i.test(event.text.trim()))return null;
 }
 const source=chat.messages.find(m=>m.id===offer.sourceEventId&&m.direction==="in");
 if(!source||source.hiddenLocally||source.editedAt||source.mediaKind||source.origin?.channel!==channel||source.origin.instance!==offer.instance||source.origin.accountNumber!==accountNumber||!Number.isFinite(Date.parse(source.at))||Date.parse(source.at)>Date.parse(sent.at))return null;
 return offer;
}
/** Revalidation covers every immutable field, not only the deterministic ID. */
export function sameAutonomousOffer(a:AutonomousOffer|null|undefined,b:AutonomousOffer){
 return Boolean(a&&(a.channel??"principal")===(b.channel??"principal")&&a.id===b.id&&a.sourceEventId===b.sourceEventId&&a.replyMessageId===b.replyMessageId&&a.accountNumber===b.accountNumber&&a.instance===b.instance&&a.customerId===b.customerId&&a.serviceId===b.serviceId&&a.service===b.service&&a.date===b.date&&a.time===b.time&&a.employeeId===b.employeeId&&a.duration===b.duration&&a.serviceType===b.serviceType&&a.address===b.address&&a.price===b.price&&a.table===b.table&&a.expiresAt===b.expiresAt&&a.kind===b.kind&&a.orderId===b.orderId&&a.oldDate===b.oldDate&&a.oldTime===b.oldTime&&a.previousScheduleFingerprint===b.previousScheduleFingerprint);
}
/** Only a unique, still-confirmed OS matching the offered terms is proof
 * of success. A cancelled, edited or duplicated record is never replayed. */
export function persistedAutonomousBooking(orders:readonly Row[],offer:AutonomousOffer){
 const matches=orders.filter(r=>r.id===(offer.kind==="reschedule"?offer.orderId:"OS-CHAT-"+offer.id));
 if(matches.length!==1)return null;
 const r=matches[0];
 if(!bookingOriginMatches(r,offer.channel??"principal",offer.accountNumber,offer.instance))return null;
 if(offer.kind==="reschedule")return r.customerId===offer.customerId&&r.date===offer.date&&r.time===offer.time&&r.techId===offer.employeeId&&r.service===offer.service&&r.serviceType===offer.serviceType&&r.address===offer.address&&Number(r.estimatedDurationMinutes)===offer.duration&&r.total===offer.price&&r.status==="Cliente confirmado"&&r.appointmentConfirmation==="Confirmado"&&r.appointmentScheduleRevision===offer.id&&r.autonomousRescheduleOfferId===offer.id&&r.autonomousRescheduleSourceEventId===offer.sourceEventId?r:null;
 return r.customerId===offer.customerId&&r.date===offer.date&&r.time===offer.time&&r.techId===offer.employeeId&&r.service===offer.service&&r.address===offer.address&&Number(r.estimatedDurationMinutes)===offer.duration&&r.status==="Cliente confirmado"&&r.appointmentConfirmation==="Confirmado"&&r.source==="ProAR IA"&&(!offer.serviceType||r.serviceType===offer.serviceType&&r.autonomousServiceType===offer.serviceType)&&r.autonomousOfferId===offer.id&&r.autonomousSourceEventId===offer.sourceEventId&&r.autonomousPriceTable===offer.table&&r.autonomousQuotedPrice===offer.price&&r.total===offer.price?r:null;
}
export function prepareConfirmedAutonomousBooking(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,offer:AutonomousOffer,now=new Date()){
 const config=settings.autonomous,customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 if((offer.channel??"principal")!==(chat.channelId??"principal")||!config?.enabled||!config.bookingEnabled||!settings.botEnabled||!config.serviceIds.includes(offer.serviceId)||config.table!==offer.table||!customer||state.customers.filter(c=>c.id===customer.id).length!==1||customer.id!==offer.customerId||clean(customer.address)!==offer.address||!/^ativ[oa]$/.test(norm(customer.status))||customer.financialStatus==="Bloqueado"||customer.billingBlocked===true)throw Error("Configuração, cliente ou endereço alterado.");
 if(offer.replyMessageId&&(!config.waitlistEnabled||!config.waitlistNotifyEnabled||settings.botTestPhone!==chat.phone))throw Error("Piloto de lista de espera desativado.");
 if(offer.kind==="reschedule")return prepareRescheduledBooking(state,settings,chat,offer,customer,now);
 const existing=state.serviceOrders.some(o=>o.id==="OS-CHAT-"+offer.id);
 if(existing){const replay=persistedAutonomousBooking(state.serviceOrders,offer);if(!replay)throw Error("OS existente alterada ou não confirmada. Confira com a equipe.");return {next:state,record:replay,replay:true,summary:"Agendamento já registrado."};}
 if(autonomousOrderNeedsReview(state,customer,chat.phone))throw Error("Já existe uma OS para conferir.");
 const current=contextualCatalog(state,offer.serviceId,1,config.table,["Serviços"],false).find(r=>r.id===offer.serviceId);
 const row=state.moduleRecords.Serviços?.find(r=>r.id===offer.serviceId);
 if(!current||!row||state.moduleRecords.Serviços?.filter(r=>r.id===offer.serviceId).length!==1||!/^ativ[oa]$/.test(norm(row.status))||current.unitPrice!==offer.price||current.name!==offer.service||Number(row?.estimatedMinutes)!==offer.duration||config.table!=="Padrão"&&current.priceRule!=="Tabela "+config.table)throw Error("Preço ou serviço atualizado.");
 const serviceType=autonomousServiceType(config,offer.serviceId);
 if(!serviceType||offer.serviceType!==serviceType)throw Error("Competência exigida pelo serviço mudou. Confira com a equipe.");
 const staff=qualifiedAutonomousStaff(state.moduleRecords["Funcionários"]??[],serviceType);
 if(!staff.some(e=>e.id===offer.employeeId))throw Error("Competência do técnico não confirmada para este serviço.");
 if(!withinBusinessHours(settings,offer.date,offer.time,offer.duration)||!autonomousRegionalSlots(state,settings.companyId,customer,offer.address,staff,serviceType,offer.date,offer.time,now,offer.duration).some(s=>s.time===offer.time&&s.employeeId===offer.employeeId))throw Error("Horário não está mais disponível.");
 const p=prepareDeskAction(state,offerAction(offer),offer.id,now);
 const record=p.record;Object.assign(record,{serviceType,autonomousServiceType:serviceType,status:"Cliente confirmado",appointmentConfirmation:"Confirmado",whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,npsEnabled:false,source:"ProAR IA",catalogItems:[{id:offer.serviceId,name:offer.service,kind:"Serviço",quantity:1}],servicesTotal:offer.price,productsTotal:0,total:offer.price,autonomousOfferId:offer.id,autonomousSourceEventId:offer.sourceEventId,autonomousQuotedPrice:offer.price,autonomousPriceTable:offer.table,changeReason:"Agendamento confirmado pelo cliente em oferta verificada",...(offer.channel&&offer.channel!=="principal"?{autonomousOriginChannel:offer.channel,autonomousOriginAccount:offer.accountNumber,autonomousOriginInstance:offer.instance}:{})});
 return p;
}
