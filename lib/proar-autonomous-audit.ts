import type {ChatConversation,ChatMessage,LocalChatSettings} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import {iaQuality} from "./proar-ia-quality.ts";
import {knowledgeReadiness} from "./proar-knowledge-governance.ts";
import {iaCoverage} from "./proar-ia-coverage.ts";
type ExecutionKind="price"|"offer"|"booking"|"handoff"|"waiting"|"other";
type HandoffReason="safety"|"existingOrder"|"customerData"|"schedule"|"technical"|"commercial"|"complaint"|"competency"|"general";
type Delivery="accepted"|"delivered"|"blocked"|"failed"|"unknown"|"pending";
const time=(v:unknown)=>Date.parse(String(v??""));
function kind(key:string,recordedHandoff:boolean,disposition?:ChatMessage["assistantDisposition"]):ExecutionKind{
 if(recordedHandoff)return "handoff";
 if(key==="proar-ia:price")return "price";
 if(key==="proar-ia:offer")return "offer";
 if(key==="proar-ia:booked")return "booking";
 if(["proar-ia:booking-review","proar-ia:existing","proar-ia:agenda-review"].includes(key))return "handoff";
 if(["proar-ia:review","proar-ia:no-slot","proar-ia:agenda-date"].includes(key)||key==="proar-ia:schedule-info"&&disposition==="continue")return "waiting";
 return "other";
}
function handoffReason(key:string):HandoffReason{
 if(key==="urgent")return "safety";
 if(key==="complaint")return "complaint";
 if(key==="proar-ia:competency-review")return "competency";
 if(key==="proar-ia:existing")return "existingOrder";
 if(key==="proar-ia:schedule-info"||key==="dados:corrigidos")return "customerData";
 if(key.startsWith("agenda:")||["proar-ia:booking-review","proar-ia:agenda-review"].includes(key))return "schedule";
 if(key.startsWith("tecnico:")||key.startsWith("leak:")||key.startsWith("piloto:"))return "technical";
 if(key.startsWith("informacao:")||key.startsWith("orcamento:")||key.startsWith("installation:")||key==="proar-ia:price")return "commercial";
 return "general";
}
function delivery(m:ChatMessage,now:number):Delivery{
 if(m.deliveryStatus==="failed"||m.status==="failed")return "failed";
 if(/^blocked/.test(m.status||""))return "blocked";
 if(m.deliveryStatus==="delivered"||m.deliveryStatus==="read")return "delivered";
 if(m.status==="accepted"&&m.providerMessageId)return "accepted";
 if(m.status==="unknown"||m.status==="duplicate"||m.status==="processing"&&now-time(m.at)>5*60_000||m.status==="dispatching"&&now-time(m.at)>5*60_000)return "unknown";
 return "pending";
}
export function autonomousAudit(company:string,chats:ChatConversation[],partial:boolean,settings:LocalChatSettings,state:ActionState|null,days:1|7,now=new Date()){
 const cutoff=now.getTime()-days*86400000,until=now.getTime(),counts={price:0,offer:0,booking:0,handoff:0,waiting:0,other:0},handoffReasons:Record<HandoffReason,number>={safety:0,existingOrder:0,customerData:0,schedule:0,technical:0,commercial:0,complaint:0,competency:0,general:0},deliveries={accepted:0,delivered:0,blocked:0,failed:0,unknown:0,pending:0};
 const seen=new Set<string>(),events:{kind:ExecutionKind;delivery:Delivery;at:string;contact:string;key:string}[]=[];
 for(const chat of chats){
  if(chat.companyId!==company||(chat.channelId??"principal")!=="principal")continue;
  for(const m of chat.messages){
   const key=m.assistantReplyKey||"",at=time(m.at),identity=chat.phone+":"+m.id;
   const recordedHandoff=Boolean(m.assistantDisposition==="handoff"||m.assistantDisposition===undefined&&chat.assistantHandoffAt===m.at&&m.at);
   const verifiedExtra=/^(aprendizado:|perfil:|menu:|tecnico:)/.test(key)&&m.origin?.channel==="principal"&&Boolean(m.origin.accountNumber&&m.origin.instance);
   if((!key.startsWith("proar-ia:")&&!recordedHandoff&&!verifiedExtra)||m.actor!=="local-assistant"||!["out","event"].includes(m.direction)||!Number.isFinite(at)||at<cutoff||at>until||seen.has(identity))continue;
   seen.add(identity);const k=kind(key,recordedHandoff,m.assistantDisposition),d=delivery(m,until);counts[k]++;deliveries[d]++;
   if(recordedHandoff&&m.origin?.channel==="principal"&&m.origin.instance&&m.origin.accountNumber)handoffReasons[handoffReason(key)]++;
   events.push({kind:k,delivery:d,at:m.at,contact:"••••"+chat.phone.slice(-4),key});
  }
 }
 const orders=state?state.serviceOrders.filter(o=>o.source==="ProAR IA"&&typeof o.autonomousOfferId==="string"&&o.id==="OS-CHAT-"+o.autonomousOfferId&&time(o.createdAt)>=cutoff&&time(o.createdAt)<=until):null;
 const uniqueOrders=orders?orders.filter((r,i)=>orders.findIndex(o=>o.id===r.id)===i):null;
 return {checkedAt:now.toISOString(),days,partial,knowledge:knowledgeReadiness(settings.profile,state,settings.autonomous?.serviceIds??[],now),quality:iaQuality(company,chats,days,now),coverage:iaCoverage(company,chats,state,partial,days,now),conversations:chats.filter(c=>c.companyId===company&&(c.channelId??"principal")==="principal").length,configuration:{botEnabled:settings.botEnabled,enabled:settings.autonomous?.enabled===true,bookingEnabled:settings.autonomous?.bookingEnabled===true,testMode:Boolean(settings.botTestPhone),table:settings.autonomous?.table??"Padrão",authorizedServices:settings.autonomous?.serviceIds.length??0},counts,handoffReasons,deliveries,events:events.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,40),totalEvents:events.length,bookedOrders:uniqueOrders?.length??null,orders:uniqueOrders?.sort((a,b)=>time(b.createdAt)-time(a.createdAt)).slice(0,15).map(r=>({id:String(r.id),date:String(r.date||""),time:String(r.time||""),status:String(r.status||""),createdAt:String(r.createdAt||"")}))??[],notice:"Aceite pelo provedor não comprova leitura. OS confirmadas são consultadas na base operacional, separadamente do envio de mensagens."};
}
