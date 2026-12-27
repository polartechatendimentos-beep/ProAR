import type {ChatConversation} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {actionPhone,type ActionRow} from "./chatdesk-actions.ts";
import {matchesServiceOrderFilter} from "./dashboard-order-filters.ts";
import {agendaToday} from "./agenda-calendar.ts";
export type InboundCustomerMatchStatus="found"|"not_found"|"ambiguous"|"inactive"|"unavailable"|"invalid_phone";
export type InboundOrderSummary={status:"verified"|"needs_review";openCount?:number;lateCount?:number;draftCount?:number;legacyUnlinked?:boolean};
export type InboundCustomerMatch={status:InboundCustomerMatchStatus;customerId?:string;orders?:InboundOrderSummary;history?:import("./proar-customer-history-summary").CustomerHistorySummary;coverage?:import("./proar-customer-coverage-summary").CustomerCoverageSummary;companyId:string;phone:string;channel:string;accountNumber:string;instance:string;sourceEventId:string;checkedAt:string};
const safePhone=(value:unknown)=>{try{return actionPhone(value);}catch{return "";}};
export function matchInboundCustomer(customers:readonly ActionRow[],phone:string,orders?:readonly ActionRow[],now=new Date()):Pick<InboundCustomerMatch,"status"|"customerId"|"orders">{
 const number=safePhone(phone);if(!number)return {status:"invalid_phone"};
 const matches=customers.filter(row=>[row.phone,row.whatsapp].some(value=>safePhone(value)===number));
 if(!matches.length)return {status:"not_found"};
 if(matches.length!==1)return {status:"ambiguous"};
 const row=matches[0],id=typeof row.id==="string"?row.id.trim():"";
 if(!id||id!==row.id||customers.filter(r=>r.id===row.id).length!==1)return {status:"ambiguous"};
 if(!/^ativ[oa]$/i.test(String(row.status??"").trim()))return {status:"inactive"};
 return {status:"found",customerId:id,...(orders?{orders:inboundOrderSummary(row,orders,now)}:{})};
}
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const str=(v:unknown)=>typeof v==="string"?v:"";
/** Count only explicit customer IDs and distinct OS records. Legacy name-only
 * matches are flagged for review, never attached or reported as this customer’s OS. */
export function inboundOrderSummary(customer:ActionRow,orders:readonly ActionRow[],now=new Date()):InboundOrderSummary{
 const customerId=str(customer.id),name=norm(customer.name);
 if(!customerId)return {status:"needs_review"};
 const owned=orders.filter(row=>row.customerId===customerId);
 const ids=new Map<unknown,number>();for(const row of orders)ids.set(row.id,(ids.get(row.id)??0)+1);
 if(owned.some(row=>!str(row.id).trim()||str(row.id)!==str(row.id).trim()||ids.get(row.id)!==1||!str(row.status).trim()))return {status:"needs_review"};
 const today=agendaToday(now),draft=(r:ActionRow)=>["rascunho","em elaboracao"].includes(norm(r.status));
 const filter=(r:ActionRow,kind:"Em aberto"|"Atrasadas")=>matchesServiceOrderFilter({status:str(r.status),date:str(r.date),tech:str(r.tech),checkInAt:str(r.checkInAt),checkOutAt:str(r.checkOutAt)},kind,today);
 const legacyUnlinked=Boolean(name&&orders.some(r=>!r.customerId&&norm(r.client)===name&&filter(r,"Em aberto")));
 const open=owned.filter(r=>!draft(r)&&filter(r,"Em aberto"));
 return {status:"verified",openCount:open.length,lateCount:open.filter(r=>filter(r,"Atrasadas")).length,draftCount:owned.filter(draft).length,legacyUnlinked};
}
/** Bind the internal result to the latest genuine inbound turn. Never infer
 * identity from profile name, mixed channel history or an unverified number. */
export function inboundMatchTarget(chat:ChatConversation|null,companyId:string,phone:string,origin:WhatsAppOrigin,eventId:string){
 if(!chat||chat.companyId!==companyId||chat.phone!==phone||(chat.channelId??"principal")!==origin.channel||!origin.accountNumber||!origin.instance)return false;
 const last=chat.messages.findLast(m=>m.direction==="in");
 if(last?.id!==eventId||last.hiddenLocally||last.editedAt||!Number.isFinite(Date.parse(last.at))||chat.messages.some(m=>m.direction==="in"&&Date.parse(m.at)>Date.parse(last.at)))return false;
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out");
 return turns.every(m=>m.origin?.accountNumber===origin.accountNumber&&m.origin?.channel===origin.channel&&m.origin?.instance===origin.instance);
}
export function attachInboundCustomerMatch(chat:ChatConversation|null,phone:string,snapshot:InboundCustomerMatch):ChatConversation|null{
 const origin={channel:snapshot.channel as WhatsAppOrigin["channel"],instance:snapshot.instance,accountNumber:snapshot.accountNumber};
 if(!chat||snapshot.phone!==phone||!inboundMatchTarget(chat,snapshot.companyId,phone,origin,snapshot.sourceEventId))return null;
 if(chat.inboundCustomerMatch?.sourceEventId===snapshot.sourceEventId&&Date.parse(chat.inboundCustomerMatch.checkedAt)>Date.parse(snapshot.checkedAt))return null;
 return {...chat,inboundCustomerMatch:snapshot};
}
/** Staff-facing status; old checks and unrelated connections are not current. */
export function customerMatchForChat(chat:ChatConversation,companyId:string,channel:string,accountNumber?:string){
 const match=chat.inboundCustomerMatch;
 if(!match||!accountNumber||match.companyId!==companyId||match.phone!==chat.phone||match.channel!==channel||match.accountNumber!==accountNumber)return null;
 return inboundMatchTarget(chat,companyId,chat.phone,{channel:channel as WhatsAppOrigin["channel"],accountNumber,instance:match.instance},match.sourceEventId)?match:null;
}
