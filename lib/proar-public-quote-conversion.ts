import {createHash} from "node:crypto";
import type {BudgetLinkPayload} from "./budget-link.ts";
import {budgetVersion,currentPublicBudget} from "./budget-link.ts";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import type {ChatConversation,LocalChatSettings} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {crmConversationOrigin,crmSourceMessage,quoteOriginMatches} from "./proar-crm-evidence.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {prepareCrmAction,confirmedCrmAction} from "./chatdesk-crm.ts";
import {agendaToday} from "./agenda-calendar.ts";
const decisionKey=(p:BudgetLinkPayload)=>createHash("sha256").update(JSON.stringify([p.companyId,p.budgetId,p.version,p.decision?.at,p.decision?.name,p.decision?.decision,p.decision?.comment,p.decision?.openWorkOrder])).digest("hex");
function exactLinkDelivered(chat:ChatConversation,p:BudgetLinkPayload,slug:string,now:number){
 if(!/^[a-z0-9-]{1,63}$/.test(slug)||!p.decision||! /^[A-Za-z0-9_-]{20,80}$/.test(p.token))return false;
 const m=chat.messages.filter(m=>m.direction==="in"||m.direction==="out").at(-1),at=Date.parse(m?.at||""),acceptedAt=Date.parse(p.decision.at);
 if(!m||m.direction!=="out"||m.hiddenLocally||m.editedAt||m.mediaKind||m.status!=="accepted"||!m.providerMessageId||!["delivered","read"].includes(m.deliveryStatus||"")||!Number.isFinite(at)||!Number.isFinite(acceptedAt)||at>acceptedAt||acceptedAt>now||acceptedAt-at>7*86400000)return false;
 return (m.text.match(/https:\/\/[^\s<>]+/g)||[]).some(value=>{
  try{const url=new URL(value.replace(/[).,;!]+$/g,""));
   return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&[slug+".proar.online",slug+".proar.app"].includes(url.hostname)&&url.pathname==="/orcamento/"+p.token;
  }catch{return false;}
 });
}
function exactApproval(q:ActionRow,p:BudgetLinkPayload){
 const a=q.clientApproval as Record<string,unknown>|undefined;
 return Boolean(a&&a.decision==="Aprovado"&&a.version===p.version&&a.at===p.decision?.at&&a.name===p.decision?.name&&a.openWorkOrder===true&&q.autoQuoteConsentKey===decisionKey(p));
}
export function persistedPublicQuoteOrder(state:ActionState,p:BudgetLinkPayload){
 const rows=(state.moduleRecords["Orçamentos"]||[]).filter(r=>r.id===p.budgetId),q=rows[0],orders=state.serviceOrders.filter(o=>o.sourceBudgetId===p.budgetId);
 if(rows.length!==1||!q||q.status!=="Convertido em OS"||budgetVersion(q)!==p.version||!exactApproval(q,p)||orders.length!==1)return null;
 const order=orders[0];
 return order.customerId===q.customerId&&order.autoQuoteConsentKey===decisionKey(p)&&Number(order.total)===Number(q.value)&&typeof order.id==="string"&&order.id?order.id:null;
}
/** Requires a persisted public-link decision (not request body), same test
 * contact, accepted delivery of the actual link, explicit OS authorization
 * and verified physical number. No appointment is promised. */
export function planPublicQuoteApproval(state:ActionState,chat:ChatConversation,settings:LocalChatSettings,p:BudgetLinkPayload,origin:WhatsAppOrigin,slug:string,now=new Date()){
 const when=now.getTime(),d=p.decision;
 if(!d||d.decision!=="Aprovado"||d.openWorkOrder!==true||d.version!==p.version||!d.name.trim()||!settings.autonomous?.enabled||!settings.autonomous.quoteConversionEnabled||!settings.botEnabled||!settings.botTestPhone||settings.botTestPhone!==chat.phone||!settings.botActivatedAt||Date.parse(d.at)<=Date.parse(settings.botActivatedAt)||when-Date.parse(d.at)>15*60_000||settings.companyId!==p.companyId||chat.companyId!==p.companyId||chat.assignee||chat.botPaused||chat.optOut||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,when)||!crmConversationOrigin(chat,origin)||!exactLinkDelivered(chat,p,slug,when))return null;
 const rows=(state.moduleRecords["Orçamentos"]||[]).filter(q=>q.id===p.budgetId),q=rows[0],match=matchInboundCustomer(state.customers,chat.phone);
 if(rows.length!==1||!q||match.status!=="found"||match.customerId!==q.customerId||!quoteOriginMatches(q,chat)||budgetVersion(q)!==p.version||!chat.messages.some(m=>m.id===q.crmSourceEventId&&crmSourceMessage(chat,m)))return null;
 const prior=persistedPublicQuoteOrder(state,p);if(prior)return {stage:"converted" as const,orderId:prior};
 if(!["Enviado","Aguardando retorno","Em negociação","Aprovado"].includes(String(q.status)))return null;
 // Do not reuse a different approval or allow a different sales conversion.
 if(state.serviceOrders.some(o=>o.sourceBudgetId===q.id)||(state.moduleRecords.Vendas||[]).some(o=>o.sourceBudgetId===q.id))return null;
 try{currentPublicBudget(rows,state.customers,p.budgetId,agendaToday(now));}catch{return null;}
 const items=Array.isArray(q.purchaseItems)?q.purchaseItems:[];
 if(!items.some(i=>i.kind==="Serviço")||items.filter(i=>i.kind==="Serviço").some(i=>{const id=String(i.productId||i.id),rows=(state.moduleRecords.Serviços||[]).filter(r=>r.id===id);return !settings.autonomous!.serviceIds.includes(id)||rows.length!==1||!/^ativ[oa]$/i.test(String(rows[0].status??""));}))return null;
 if(q.clientApproval&&!exactApproval(q,p))return null;
 if(exactApproval(q,p)){
  const prepared=prepareCrmAction(state,chat,{action:"convert",phone:chat.phone,budgetId:p.budgetId},now);
  if(prepared.replay||!prepared.orderId)return null;
  const order=prepared.next.serviceOrders.find(o=>o.id===prepared.orderId);
  if(!order||order.date||order.time||order.tech||order.status!=="Aberta")return null;
  Object.assign(order,{autoQuoteConsentKey:decisionKey(p),source:"ProAR IA",npsEnabled:false});
  if(!confirmedCrmAction(prepared.next,prepared,chat))return null;
  return {stage:"convert" as const,next:prepared.next,orderId:prepared.orderId};
 }
 const next=structuredClone(state),row=next.moduleRecords["Orçamentos"].find(r=>r.id===q.id)!;
 Object.assign(row,{status:"Aprovado",clientApproval:{...d},autoQuoteConsentKey:decisionKey(p),changeReason:"Aceite explícito de orçamento por link vigente com autorização de abertura de OS"});
 return {stage:"approval" as const,next};
}
