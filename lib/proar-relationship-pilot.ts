import {createHash} from "node:crypto";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {actionPhone} from "./chatdesk-actions.ts";
import type {ChatConversation,ChatMessage,LocalChatSettings} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {crmConversationOrigin,crmSourceMessage,crmFollowUp,quoteOriginMatches} from "./proar-crm-evidence.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {agendaToday,shiftAgendaDate} from "./agenda-calendar.ts";
import {buildPostSaleContext,npsReadiness} from "./proar-attendance-postsale.ts";
import {publicServiceProjection,matchesServiceProjection,validTrackingId,validTrackingToken} from "./proar-service-tracking-proof.ts";
import {budgetVersion,currentPublicBudget,type BudgetLinkPayload} from "./budget-link.ts";
import {npsRequestMessage} from "./service-order-nps.ts";
import {clearVerifiedAutomaticEchoHold} from "./chatdesk-automatic-hold.ts";
import {completeChatSend} from "./chatdesk-delivery.ts";
const phone=(v:unknown)=>{try{return actionPhone(v);}catch{return "";}};
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase();
const time=(v:unknown)=>Date.parse(String(v??""));
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const direct=(m:ChatMessage,origin:WhatsAppOrigin)=>m.origin?.channel===origin.channel&&m.origin?.instance===origin.instance&&m.origin?.accountNumber===origin.accountNumber;
export type RelationshipEvidence={slug:string;tracking?:ActionRow;npsAnswers?:ActionRow[]|null;budgets:BudgetLinkPayload[]};
export type RelationshipNotice={id:string;sourceId:string;legacySourceId?:string;kind:"nps"|"maintenance"|"contract"|"quote";recordId:string;orderId?:string;fingerprint:string;sourceAt:string;text:string;origin:WhatsAppOrigin};
const businessTime=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
function inBusinessHours(settings:LocalChatSettings,now:Date){
 const parts=businessTime.formatToParts(now),read=(type:string)=>parts.find(p=>p.type===type)?.value||"",day=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(read("weekday")),t=read("hour")+":"+read("minute"),valid=/^([01]\d|2[0-3]):[0-5]\d$/;
 return day>=0&&settings.businessHours?.some(row=>row.day===day&&valid.test(row.opens)&&valid.test(row.closes)&&row.opens<row.closes&&t>=row.opens&&t<row.closes);
}
function exactLink(m:ChatMessage,path:string,token:string,slug:string){
 return (m.text.match(/https:\/\/[^\s<>]+/g)||[]).some(value=>{try{const u=new URL(value.replace(/[).,;!]+$/g,""));return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&[slug+".proar.online",slug+".proar.app"].includes(u.hostname)&&u.pathname===path+token;}catch{return false;}});
}
function delivered(m:ChatMessage,origin:WhatsAppOrigin){
 return m.direction==="out"&&direct(m,origin)&&!m.hiddenLocally&&!m.editedAt&&!m.mediaKind&&m.status==="accepted"&&Boolean(m.providerMessageId)&&["delivered","read"].includes(m.deliveryStatus||"");
}
/** Restricted to a customer-initiated 24h window, configured business hours,
 * specific verified consent and exact current records. No template is assumed
 * for an outside-window message; staff may review it separately. */
export function planRelationshipNotice(state:ActionState&{_companyId?:string},settings:LocalChatSettings,chat:ChatConversation,origin:WhatsAppOrigin,evidence:RelationshipEvidence,now=new Date()):RelationshipNotice|null{
 const ms=now.getTime(),activated=time(settings.botActivatedAt),today=agendaToday(now);
 if(!Number.isFinite(ms)||!Number.isFinite(activated)||! /^[a-z0-9-]{1,63}$/.test(evidence.slug)||settings.companyId!==chat.companyId||state._companyId!==chat.companyId||!settings.botEnabled||!settings.autonomous?.enabled||!settings.autonomous.relationshipNotifyEnabled||settings.botTestPhone!==chat.phone||!settings.botTestPhone||chat.optOut||chat.assignee||chat.botPaused||chat.assistantHandoffAt||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,ms)||!crmConversationOrigin(chat,origin)||!inBusinessHours(settings,now)||chat.messages.length>=1499)return null;
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),last=turns.at(-1),input=turns.findLast(m=>m.direction==="in");
 if(!last||!input||!crmSourceMessage(chat,input,origin)||last.direction!=="out"||last.status!=="accepted"||!last.providerMessageId||last.deliveryStatus==="failed"||last.hiddenLocally||last.editedAt||!Number.isFinite(time(input.at))||time(input.at)<=activated||ms-time(input.at)>=24*3600000||time(input.at)>ms||!Number.isFinite(time(last.at))||time(last.at)>ms||ms-time(last.at)<15*60000||turns.some(m=>m.direction==="out"&&["processing","dispatching","unknown","duplicate"].includes(m.status||"")))return null;
 const match=matchInboundCustomer(state.customers,chat.phone),customer=state.customers.find(c=>c.id===match.customerId);
 if(match.status!=="found"||!customer||customer.whatsappOptOut===true)return null;
 const post=buildPostSaleContext(state,chat.phone,{pmoc:false,contracts:true},now);
 const owned=state.serviceOrders.filter(o=>o.id===chat.orderId&&o.customerId===match.customerId),order=owned.length===1?owned[0]:null;
 const eligibleOrder=order&&order.whatsappConsent===true&&order.whatsappUpdatesEnabled===true&&order.whatsappOptOut!==true&&phone(order.whatsappPhone)===chat.phone&&(!order.autonomousOriginChannel||order.autonomousOriginChannel===origin.channel&&order.autonomousOriginAccount===origin.accountNumber&&order.autonomousOriginInstance===origin.instance);
 const result:RelationshipNotice[]=[];
 const add=(kind:RelationshipNotice["kind"],recordId:string,key:string,text:string,sourceAt:string,proof:unknown,orderId?:string,legacySourceId?:string)=>{
  const id="relationship:"+hash([chat.companyId,kind,recordId,key]);if(!chat.messages.some(m=>m.id===id))result.push({id,sourceId:id,kind,recordId,orderId,legacySourceId,sourceAt,text,origin,fingerprint:hash(proof)});
 };
 if(eligibleOrder&&order&&validTrackingId(order.id)){
  const token=order.trackingToken,completion=time(order.checkOutAt??order.completedAt);
  if(post.items.some(i=>i.kind==="nps"&&i.orderId===order.id)&&validTrackingToken(token)&&Number.isFinite(completion)&&completion>activated&&ms-completion<=24*3600000&&ms>=completion&&evidence.tracking&&npsReadiness(chat.companyId,order,evidence.tracking,evidence.npsAnswers??null,now)==="ready"){
   const projection=publicServiceProjection(state,chat.companyId,order.id,token),sent=turns.filter(m=>delivered(m,origin)&&exactLink(m,"/os/",token,evidence.slug));
   if(projection&&matchesServiceProjection(evidence.tracking,projection)&&sent.length>=1&&!sent.some(m=>/avaliac|satisfacao|nota de 0 a 10|avaliar/.test(norm(m.text))))add("nps",order.id,"once",npsRequestMessage(order.id,"https://"+evidence.slug+".proar.online/os/"+token),String(order.checkOutAt??order.completedAt),[projection,evidence.tracking.revision,sent[0].id],order.id);
  }
  for(const item of post.items.filter(i=>i.kind==="maintenance"&&i.orderId===order.id&&i.date&&i.date<=today&&i.date>=shiftAgendaDate(today,-7))){
   const rows=(state.moduleRecords.Lembretes??[]).filter(r=>r.id===item.id),r=rows[0];
   if(rows.length!==1||r.status!=="Agendado"||r.whatsappConsent!==true||r.whatsappOptOut===true||phone(r.category)!==chat.phone)continue;
   add("maintenance",item.id,item.date!,"Olá! Há uma manutenção preventiva prevista para a OS "+order.id+". Se quiser, podemos conferir um novo atendimento por aqui.",input.at,[order.id,r.id,r.date,r.status,order.reminderDate],order.id,"reminder:"+r.id+":"+r.date);
  }
 }
 for(const item of post.items.filter(i=>i.kind==="contract"&&i.date&&i.date>=today&&i.date<=shiftAgendaDate(today,30))){
  if(!validTrackingId(item.id)||norm(input.text)!==norm("AUTORIZO UM LEMBRETE DE RENOVAÇÃO DO CONTRATO "+item.id))continue;
  add("contract",item.id,item.date!,"Conforme seu pedido, o contrato "+item.id+" consta com vigência até "+item.date!.split("-").reverse().join("/")+". Se quiser, a equipe pode conferir as condições aplicáveis. Não foi feita renovação.",input.at,[item.id,item.date,input.id]);
 }
 for(const p of evidence.budgets){
  if(p.companyId!==chat.companyId||p.decision||!validTrackingId(p.budgetId)||!validTrackingToken(p.token))continue;
  const budgets=state.moduleRecords["Orçamentos"]??[],q=budgets.find(r=>r.id===p.budgetId);
  if(!q||q.customerId!==match.customerId||!quoteOriginMatches(q,chat)||q.clientApproval||!["Enviado","Aguardando retorno","Em negociação"].includes(String(q.status))||budgetVersion(q)!==p.version||state.serviceOrders.some(o=>o.sourceBudgetId===q.id)||(state.moduleRecords.Vendas??[]).some(v=>v.sourceBudgetId===q.id))continue;
  try{currentPublicBudget(budgets,state.customers,p.budgetId,today);}catch{continue;}
  const linked=turns.filter(m=>delivered(m,origin)&&exactLink(m,"/orcamento/",p.token,evidence.slug)&&m.text.split(/[^#A-Za-z0-9-]+/).includes(p.budgetId));
  const task=chat.followUpTask,autoTask=(task?.sourceRule==="crm-quote-no-reply-48h"||task?.sourceRule==="crm-quote-review-2h")&&task.sourceKey===q.crmLeadKey;
  const follow=crmFollowUp(autoTask?{...chat,followUpTask:undefined}:chat,q,now);
  if(!follow||follow.hours!==2||linked.length!==1||linked[0]!==last||time(last.at)<=activated)continue;
  add("quote",p.budgetId,p.version,"Conseguiu conferir o orçamento "+p.budgetId+"? Se ficou alguma dúvida, posso ajudar por aqui. Se não quiser mais receber retornos, é só avisar.",last.at,[p.budgetId,p.version,p.revision,linked[0].id,chat.marketingConsent?.evidenceId]);
 }
 // One active notice per run; if two equally eligible records, leave for review.
 for(const kind of ["nps","maintenance","contract","quote"] as const){const rows=result.filter(r=>r.kind===kind);if(rows.length>1)return null;if(rows.length===1)return rows[0];}
 return null;
}
export function reserveRelationshipNotice(chat:ChatConversation,n:RelationshipNotice,now=new Date()){
 if(chat.messages.some(m=>m.id===n.id))return null;
 const m:ChatMessage={id:n.id,direction:"out",actor:"local-assistant",origin:n.origin,text:n.text,at:now.toISOString(),status:"processing",assistantReplyKey:"proar-ia:relationship:"+n.kind,assistantDisposition:"continue"};
 return {...chat,updatedAt:m.at,messages:[...chat.messages,m]};
}
export function relationshipStillAllowed(state:ActionState&{_companyId?:string},settings:LocalChatSettings,chat:ChatConversation,n:RelationshipNotice,e:RelationshipEvidence,now=new Date()){
 const row=chat.messages.findLast(m=>m.direction==="in"||m.direction==="out");if(row?.id!==n.id||row.status!=="processing"||row.text!==n.text||!direct(row,n.origin))return false;
 const next=planRelationshipNotice(state,settings,{...chat,messages:chat.messages.filter(m=>m.id!==n.id)},n.origin,e,now);
 return Boolean(next&&next.id===n.id&&next.text===n.text&&next.fingerprint===n.fingerprint);
}
export function finishRelationshipNotice(chat:ChatConversation,n:RelationshipNotice,status:string,providerId?:string){
 const row=chat.messages.find(m=>m.id===n.id&&m.direction==="out");
 if(!row||!["processing","dispatching"].includes(row.status||"")||!direct(row,n.origin)||row.text!==n.text||status==="accepted"&&!providerId)return null;
 const echoes=providerId?chat.messages.filter(m=>m!==row&&(m.id===providerId||m.providerMessageId===providerId)):[];
 if(echoes.some(m=>m.direction!=="out"||m.text!==row.text||!direct(m,n.origin)))return null;
 return clearVerifiedAutomaticEchoHold(chat,completeChatSend({...chat,messages:chat.messages.filter(m=>!echoes.includes(m)).map(m=>m===row&&echoes[0]?.deliveryStatus?{...m,deliveryStatus:echoes[0].deliveryStatus}:m)},n.id,status,providerId),n.id,providerId,echoes.length===1);
}
