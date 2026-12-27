import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {actionPhone} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {agendaToday,shiftAgendaDate,validAgendaDate} from "./agenda-calendar.ts";
import {npsSurveyOpen} from "./service-order-nps.ts";
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(v);
const date=(v:unknown)=>typeof v==="string"&&validAgendaDate(v)?v:"";
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
const unique=(rows:ActionRow[],id:unknown)=>rows.filter(r=>r.id===id).length===1;
function samePhone(value:unknown,phone:string){try{return actionPhone(value)===actionPhone(phone);}catch{return false;}}
const completed=(r:ActionRow)=>/^(concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(norm(r.status));
function pastCompletion(order:ActionRow,now:Date){
 const raw=String(order.completedAt||order.checkOutAt||""),at=Date.parse(raw);
 return /^\d{4}-\d{2}-\d{2}T/.test(raw)&&Number.isFinite(at)&&at<=now.getTime()?at:null;
}
export type PostSaleOpportunity={kind:"nps"|"maintenance"|"pmoc"|"contract";id:string;orderId?:string;date?:string;state:"review"|"ready"|"answered"|"priority"|"due"|"overdue"};
export type PostSaleContext={status:"found"|"unresolved";checkedAt:string;items:PostSaleOpportunity[];notice:string};
export const postSaleQuestion=(text:string)=>/\b(?:avaliacao|satisfacao|nps|retorno|garantia|preventiva|manutencao|pmoc|contrato|renovar|renovacao)\b/.test(norm(text));
/** Only existing authorized records, never a six-month default or guessed
 * contract term. Consent and explicit stored destination govern NPS/reminder. */
export function buildPostSaleContext(state:ActionState,phone:string,allowed:{pmoc:boolean;contracts:boolean},now=new Date()):PostSaleContext{
 const checkedAt=now.toISOString(),match=matchInboundCustomer(state.customers,phone);
 if(match.status!=="found"||!match.customerId)return {status:"unresolved",checkedAt,items:[],notice:"Confirme o cadastro e a titularidade."};
 const customerId=match.customerId,today=agendaToday(now),soon=shiftAgendaDate(today,30),renew=shiftAgendaDate(today,60);
 const owned=state.serviceOrders.filter(o=>o.customerId===customerId&&validId(o.id)&&unique(state.serviceOrders,o.id));
 const communication=owned.filter(o=>completed(o)&&o.whatsappConsent===true&&o.whatsappOptOut!==true&&samePhone(o.whatsappPhone,phone)&&pastCompletion(o,now)!==null);
 const items:PostSaleOpportunity[]=[];
 for(const o of communication.filter(o=>npsSurveyOpen(o)&&typeof o.trackingToken==="string"&&/^[A-Za-z0-9_-]{20,120}$/.test(o.trackingToken)&&typeof o.clientSignature==="string"&&o.clientSignature.trim()&&now.getTime()-pastCompletion(o,now)!<=30*86400000).sort((a,b)=>pastCompletion(b,now)!-pastCompletion(a,now)!).slice(0,5)){
  items.push({kind:"nps",id:String(o.id),orderId:String(o.id),state:"review"});
 }
 const reminders=state.moduleRecords.Lembretes??[];
 for(const r of reminders){
  if(!validId(r.id)||!unique(reminders,r.id)||!["Pendente","Agendado"].includes(String(r.status)))continue;
  const linked=communication.filter(o=>o.id===r.serviceOrderId&&o.reminderEnabled===true&&date(o.reminderDate)===date(r.date)&&o.reminderStatus!=="Enviado");
  const due=date(r.date);
  if(linked.length!==1||!due||due>soon||due<agendaToday(new Date(pastCompletion(linked[0],now)!))||reminders.filter(x=>x.serviceOrderId===r.serviceOrderId&&x.date===r.date).length!==1)continue;
  items.push({kind:"maintenance",id:r.id,orderId:String(r.serviceOrderId),date:due,state:due<today?"overdue":"due"});
 }
 if(allowed.pmoc){
  const plans=state.moduleRecords.PMOC??[];
  for(const p of plans){
   const due=date(p.expiresAt),start=date(p.startsAt);
   if(p.customerId!==customerId||!validId(p.id)||!unique(plans,p.id)||norm(p.status)!=="ativo"||!start||!due||start>today||due<start||due>renew)continue;
   items.push({kind:"pmoc",id:p.id,date:due,state:due<today?"overdue":"due"});
  }
 }
 if(allowed.contracts){
  const contracts=state.moduleRecords.Certames??[];
  for(const c of contracts){
   const due=date(c.endDate),start=date(c.date);
   if(c.certameCustomerId!==customerId||c.customerId&&c.customerId!==customerId||!validId(c.id)||!unique(contracts,c.id)||!["em vigencia","proximo do vencimento"].includes(norm(c.status))||!due||!start||start>today||due<start||due>renew)continue;
   items.push({kind:"contract",id:c.id,date:due,state:due<today?"overdue":"due"});
  }
 }
 return {status:"found",checkedAt,items:items.sort((a,b)=>Number(b.state==="overdue")-Number(a.state==="overdue")||(a.date||"9999").localeCompare(b.date||"9999")).slice(0,16),notice:"Somente registros vinculados, para revisão interna. Não há novo disparo, reserva, renovação ou alteração de contrato."};
}
/** Exact snapshot and answer must be verified. Never return the tracking token
 * or free-form comment to the assistant; only readiness or answer state. */
export function npsReadiness(company:string,order:ActionRow,snapshot:ActionRow|undefined,answers:ActionRow[]|null,now=new Date()):PostSaleOpportunity["state"]{
 if(!snapshot||snapshot.companyId!==company||snapshot.orderId!==order.id||snapshot.token!==order.trackingToken||!npsSurveyOpen(snapshot)||!npsSurveyOpen(order)||answers===null||answers.length>1)return "review";
 if(!answers.length)return "ready";
 const a=answers[0],at=Date.parse(String(a.answeredAt||""));
 if(a.companyId!==company||a.orderId!==order.id||typeof a.score!=="number"||!Number.isInteger(a.score)||a.score<0||a.score>10||!Number.isFinite(at)||at>now.getTime())return "review";
 return a.score<=6?"priority":"answered";
}
