import {localTriage,type ChatConversation} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
const timestamp=(v:unknown)=>Date.parse(String(v??""));
/** Period coverage for the original autonomous connection. No text, phone,
 * customer identifier or private data is returned. Delivered replies are not
 * assumed to resolve the customer case. */
export function iaCoverage(companyId:string,chats:readonly ChatConversation[],state:ActionState|null,partial:boolean,days:1|7,now=new Date()){
 const until=now.getTime(),since=until-days*86400000;
 const inPeriod=(at:unknown)=>{const t=timestamp(at);return Number.isFinite(t)&&t>=since&&t<=until;};
 const groups=new Map<string,ChatConversation[]>();
 for(const chat of chats){
  if(chat.companyId!==companyId||(chat.channelId??"principal")!=="principal"||!chat.messages.some(m=>m.direction==="in"&&inPeriod(m.at)))continue;
  const rows=groups.get(chat.phone)||[];rows.push(chat);groups.set(chat.phone,rows);
 }
 const result={total:groups.size,eligible:0,unverified:0,exceptions:0,human:0,awaiting:0,deliveredByIA:0,bookingVerified:state?0:null as number|null,coveragePercent:null as number|null,partial};
 for(const rows of groups.values()){
  const chat=rows[0],messages=chat.messages.filter(m=>(m.direction==="in"||m.direction==="out")&&inPeriod(m.at));
  const inbound=messages.filter(m=>m.direction==="in"),latest=inbound.reduce((a,b)=>timestamp(b.at)>=timestamp(a.at)?b:a);
  const origin=latest.origin;
  if(rows.length!==1||!origin?.instance||!origin.accountNumber||origin.channel!=="principal"||messages.some(m=>m.hiddenLocally||m.editedAt||!m.origin||m.origin.instance!==origin.instance||m.origin.accountNumber!==origin.accountNumber||m.origin.channel!==origin.channel)||new Set(messages.map(m=>m.direction+":"+m.id)).size!==messages.length){result.unverified++;continue;}
  if(chat.optOut||chat.intake?.urgent||inbound.some(m=>{const t=localTriage(m.text);return t.optOut||t.urgent;})){result.exceptions++;continue;}
  result.eligible++;
  const human=Boolean(chat.assignee||chat.botPaused||chat.assistantHandoffAt&&inPeriod(chat.assistantHandoffAt)||messages.some(m=>m.direction==="out"&&(m.actor!=="local-assistant"||m.assistantDisposition==="handoff")));
  if(human){result.human++;continue;}
  const replies=messages.filter(m=>m.direction==="out"&&m.actor==="local-assistant"&&m.id==="local:"+latest.id&&m.status==="accepted"&&Boolean(m.providerMessageId)&&["delivered","read"].includes(m.deliveryStatus||"")&&timestamp(m.at)>=timestamp(latest.at));
  if(replies.length!==1){result.awaiting++;continue;}
  result.deliveredByIA++;
  // A booking is a completed ERP operation, not a claim of total resolution.
  const reply=replies[0],orderId=chat.orderId;
  if(state&&result.bookingVerified!==null&&orderId&&reply.assistantReplyKey==="proar-ia:booked"){
   const orders=state.serviceOrders.filter(o=>o.id===orderId),order=orders[0],customer=matchInboundCustomer(state.customers,chat.phone);
   if(orders.length===1&&customer.status==="found"&&order.customerId===customer.customerId&&order.source==="ProAR IA"&&typeof order.autonomousOfferId==="string"&&order.id==="OS-CHAT-"+order.autonomousOfferId&&order.status==="Cliente confirmado"&&order.appointmentConfirmation==="Confirmado"&&inPeriod(order.createdAt)&&reply.text.includes(orderId)&&chat.messages.filter(m=>m.direction==="event"&&m.actor==="ProAR IA"&&m.id==="proar-ia-booking:"+order.autonomousOfferId&&inPeriod(m.at)).length===1)result.bookingVerified++;
  }
 }
 if(!partial&&result.eligible)result.coveragePercent=Math.round(result.deliveredByIA/result.eligible*1000)/10;
 return result;
}
