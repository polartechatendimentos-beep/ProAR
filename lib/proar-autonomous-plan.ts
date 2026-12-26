import {createHash} from "node:crypto";
import {commercialSeed,contextualCatalog} from "./proar-attendance-commercial.ts";
import {localTriage,type ChatConversation,type LocalChatSettings} from "./chatdesk-local.ts";
import {verifiedContextEvent} from "./proar-attendance-system-context.ts";
import {candidateQuickSlots,parseQuickSchedule} from "./quick-schedule-local.ts";
import {uniqueAppointmentCustomer,prepareDeskAction,type ActionState} from "./chatdesk-actions.ts";
import type {AutonomousConfig} from "./proar-autonomous-config.ts";
type Row=Record<string,unknown>;
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const open=(r:Row)=>!/cancelad|concluid|finalizad|encerrad|faturad/.test(norm(r.status));
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
function uuid(seed:string){const h=createHash("sha256").update(seed).digest("hex");return [h.slice(0,8),h.slice(8,12),"4"+h.slice(13,16),"8"+h.slice(17,20),h.slice(20,32)].join("-");}
export type AutonomousOffer={id:string;sourceEventId:string;accountNumber:string;instance:string;customerId:string;serviceId:string;service:string;date:string;time:string;employeeId:string;duration:number;address:string;price:number;table:string;expiresAt:number};
export type AutonomousPlan={key:string;reply:string;first:boolean;handoff:boolean;offer?:AutonomousOffer};
export function autonomousAllowed(settings:LocalChatSettings,chat:ChatConversation,eventId:string,accountNumber:string,now:number){
 const a=settings.autonomous;
 return Boolean(a?.enabled&&settings.botEnabled&&settings.botActivatedAt&&(!settings.botTestPhone||settings.botTestPhone===chat.phone)&&!chat.assignee&&!chat.botPaused&&!chat.optOut&&verifiedContextEvent(chat,settings.companyId,"principal",accountNumber,eventId)&&chat.messages.some(m=>m.id===eventId&&m.direction==="in"&&Date.parse(m.at)>=Date.parse(settings.botActivatedAt!)&&now-Date.parse(m.at)<15*60_000&&Date.parse(m.at)<=now+60_000));
}
function sameService(state:ActionState,config:AutonomousConfig,text:string){
 const seed=commercialSeed("valor "+text);
 if(!seed.query)return null;
 const all=state.moduleRecords.Serviços??[];
 const found=contextualCatalog(state,seed.query,Number(seed.quantity),config.table,["Serviços"],false);
 if(found.length!==1||!config.serviceIds.includes(found[0].id)||found[0].unitPrice===null||found[0].total===null||config.table!=="Padrão"&&found[0].priceRule!==("Tabela "+config.table))return null;
 const selected=found[0],row=all.filter(r=>r.id===selected.id);
 if(/instala|higieniza/.test(seed.query)&&!/[0-9]/.test(seed.query)&&!norm(text).includes(norm(selected.name))&&norm(selected.name)!==norm(seed.query))return null;
 return row.length===1&&/^ativ[oa]$/.test(norm(row[0].status))&&selected.unitPrice!<=10_000_000&&Math.abs(Math.round(selected.unitPrice!*100)-selected.unitPrice!*100)<1e-6?{selected,row:row[0]}:null;
}
function withinBusinessHours(settings:LocalChatSettings,date:string,time:string,duration:number){
 const day=new Date(date+"T12:00:00Z").getUTCDay(),window=settings.businessHours?.find(r=>r.day===day);
 const mins=(s:string)=>/^\d{2}:\d{2}$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
 return Boolean(window&&mins(time)>=mins(window.opens)&&mins(time)+duration<=mins(window.closes));
}
export function planAutonomousReply(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,eventId:string,accountNumber:string,now=new Date()):AutonomousPlan|null{
 if(!autonomousAllowed(settings,chat,eventId,accountNumber,now.getTime()))return null;
 const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in")!,triage=localTriage(event.text),config=settings.autonomous!;
 if(triage.urgent||triage.optOut||event.mediaKind||/\b(?:boleto|pix|nota fiscal|cobranca|licitacao|contrato)\b/.test(norm(event.text))||/falar com|atendente|humano|reagendar|cancelar/.test(norm(event.text)))return null;
 const q=norm(event.text),scheduling=/\b(?:agendar|agende|marcar|marque|horario disponivel)\b/.test(q),pricing=/\b(?:preco|valor|quanto|orcamento|cotacao)\b/.test(q);
 if(!scheduling&&!pricing)return null;
 const found=sameService(state,config,event.text),first=!chat.messages.some(m=>m.direction==="out"&&m.actor==="local-assistant");
 if(!found)return {key:"proar-ia:review",reply:"Preciso confirmar o serviço e as condições com a equipe antes de informar preço ou horário. Pode indicar o tipo e a capacidade do aparelho?",first,handoff:false};
 const {selected,row}=found;
 const quote=selected.name+": "+money(selected.unitPrice!)+" por "+selected.unit+(selected.quantity!==1?" • "+selected.quantity+" unidades, subtotal "+money(selected.total!):"")+". Valor conforme a tabela cadastrada, sujeito à conferência das condições do local e materiais.";
 if(!scheduling||!config.bookingEnabled)return {key:"proar-ia:price",reply:quote+(scheduling?" A equipe precisa conferir a agenda antes de marcar.": " Se desejar, informe o dia e o endereço do atendimento."),first,handoff:scheduling};
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone),address=clean(customer?.address),duration=Number(row.estimatedMinutes);
 if(!customer||state.customers.filter(c=>c.id===customer.id).length!==1||norm(customer.status)!=="ativo"&&norm(customer.status)!=="ativa"||customer.financialStatus==="Bloqueado"||customer.billingBlocked===true||!address||!norm(event.text).includes(norm(address))||norm(address).length<10||!Number.isInteger(duration)||duration<15||duration>480||selected.quantity!==1)return {key:"proar-ia:schedule-info",reply:quote+" Para consultar a agenda, informe o endereço completo da visita, o dia desejado e confirme que é para um aparelho.",first,handoff:false};
 if(state.serviceOrders.some(o=>open(o)&&(o.customerId===customer.id||!o.customerId&&norm(o.client)===norm(customer.name))))return {key:"proar-ia:existing",reply:"Há um atendimento a conferir no cadastro. A equipe precisa verificar a ordem existente antes de abrir outra visita.",first,handoff:true};
 let fields;try{fields=parseQuickSchedule(event.text,now).fields;}catch{return {key:"proar-ia:agenda-review",reply:"Preciso que a equipe confira os dados e a data antes de agendar.",first,handoff:true};}
 const date=fields.appointment.date;
 if(!date)return {key:"proar-ia:agenda-date",reply:quote+" Qual dia você prefere para o atendimento?",first,handoff:false};
 const staff=state.moduleRecords["Funcionários"]??[];
 const candidates=candidateQuickSlots(state.serviceOrders,staff,date,fields.appointment.time,now,duration);
 for(const slot of candidates){
  const employees=staff.filter(r=>r.name===slot.tech&&/^ativ[oa]$/.test(norm(r.status))&&r.id);
  if(employees.length!==1||!withinBusinessHours(settings,slot.date,slot.time,duration))continue;
  const id=uuid(JSON.stringify([settings.companyId,accountNumber,chat.phone,eventId,slot.date,slot.time,employees[0].id]));
  const offer={id,sourceEventId:eventId,accountNumber,instance:event.origin!.instance,customerId:String(customer.id),serviceId:selected.id,service:selected.name,date:slot.date,time:slot.time,employeeId:String(employees[0].id),duration,address,price:selected.unitPrice!,table:config.table,expiresAt:now.getTime()+20*60_000};
  try{prepareDeskAction(state,offerAction(offer),id,now);}catch{continue;}
  return {key:"proar-ia:offer",first,handoff:false,offer,reply:quote+" Encontrei uma opção na agenda: "+date.split("-").reverse().join("/")+" às "+slot.time+", no endereço que você informou. Ainda não está reservado. Para aceitar, responda CONFIRMAR AGENDAMENTO "+id+". Validade de 20 minutos, sujeito à disponibilidade na confirmação."};
 }
 return {key:"proar-ia:no-slot",reply:"Não encontrei horário compatível nessa data. Qual outro dia você prefere? Nenhuma visita foi reservada.",first,handoff:false};
}
export function offerAction(o:AutonomousOffer){return {kind:"schedule" as const,fields:[o.customerId,o.date,o.time,String(o.duration),o.employeeId,o.service,o.address]};}
export function confirmedOffer(chat:ChatConversation,eventId:string,accountNumber:string,now=new Date()){
 const offer=chat.autonomousOffer;
 const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in");
 if(!offer||!event||offer.accountNumber!==accountNumber||event.origin?.instance!==offer.instance||offer.expiresAt<now.getTime()||!verifiedContextEvent(chat,chat.companyId,"principal",accountNumber,eventId)||chat.assignee||chat.botPaused)return null;
 if(event.text.trim().toUpperCase()!==("CONFIRMAR AGENDAMENTO "+offer.id).toUpperCase())return null;
 const sent=chat.messages.find(m=>m.id==="local:"+offer.sourceEventId&&m.assistantReplyKey==="proar-ia:offer"&&m.direction==="out"&&(m.status==="accepted"||Boolean(m.providerMessageId)));
 if(!sent||Date.parse(event.at)<Date.parse(sent.at)||chat.messages.slice(chat.messages.indexOf(sent)+1).some(m=>(m.direction==="in"||m.direction==="out")&&m.id!==event.id))return null;
 return offer;
}
export function prepareConfirmedAutonomousBooking(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,offer:AutonomousOffer,now=new Date()){
 const config=settings.autonomous,customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 if(!config?.enabled||!config.bookingEnabled||!settings.botEnabled||!config.serviceIds.includes(offer.serviceId)||config.table!==offer.table||!customer||customer.id!==offer.customerId||clean(customer.address)!==offer.address||!/^ativ[oa]$/.test(norm(customer.status))||customer.financialStatus==="Bloqueado"||customer.billingBlocked===true)throw Error("Configuração, cliente ou endereço alterado.");
 const existing=state.serviceOrders.find(o=>o.id==="OS-CHAT-"+offer.id);
 if(existing&&existing.customerId===offer.customerId&&existing.date===offer.date&&existing.time===offer.time&&existing.techId===offer.employeeId&&existing.service===offer.service)return {next:state,record:existing,replay:true,summary:"Agendamento já registrado."};
 if(state.serviceOrders.some(o=>open(o)&&(o.customerId===customer.id||!o.customerId&&norm(o.client)===norm(customer.name))))throw Error("Já existe uma OS para conferir.");
 const current=contextualCatalog(state,offer.serviceId,1,config.table,["Serviços"],false).find(r=>r.id===offer.serviceId);
 const row=state.moduleRecords.Serviços?.find(r=>r.id===offer.serviceId);
 if(!current||!row||!/^ativ[oa]$/.test(norm(row.status))||current.unitPrice!==offer.price||current.name!==offer.service||Number(row?.estimatedMinutes)!==offer.duration||config.table!=="Padrão"&&current.priceRule!=="Tabela "+config.table)throw Error("Preço ou serviço atualizado.");
 const staff=state.moduleRecords["Funcionários"]??[];
 if(!withinBusinessHours(settings,offer.date,offer.time,offer.duration)||!candidateQuickSlots(state.serviceOrders,staff,offer.date,offer.time,now,offer.duration).some(s=>s.time===offer.time&&staff.some(e=>e.id===offer.employeeId&&e.name===s.tech)))throw Error("Horário não está mais disponível.");
 const p=prepareDeskAction(state,offerAction(offer),offer.id,now);
 const record=p.record;Object.assign(record,{status:"Cliente confirmado",appointmentConfirmation:"Confirmado",whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,npsEnabled:false,source:"ProAR IA",catalogItems:[{id:offer.serviceId,name:offer.service,kind:"Serviço",quantity:1}],servicesTotal:offer.price,productsTotal:0,total:offer.price,autonomousOfferId:offer.id,autonomousSourceEventId:offer.sourceEventId,autonomousQuotedPrice:offer.price,autonomousPriceTable:offer.table,changeReason:"Agendamento confirmado pelo cliente em oferta verificada"});
 return p;
}
