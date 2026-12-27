import {localTriage,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";
type Counts={total:number;eligible:number;unverified:number;exceptions:number;human:number;resolvedByCustomer:number;bookingVerified:number;awaiting:number;deliveryReview:number};
const blank=():Counts=>({total:0,eligible:0,unverified:0,exceptions:0,human:0,resolvedByCustomer:0,bookingVerified:0,awaiting:0,deliveryReview:0});
const time=(v:unknown)=>Date.parse(String(v??""));
/** Deliberately strict: acknowledgments, "ok", questions, conditionals and
 * mixed statements are not proof. Only a complete affirmative utterance. */
export function explicitResolution(text:string){
 const s=text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim().replace(/[.!]+$/g,"").trim();
 return /^(?:(?:sim[, ]+)?(?:resolveu(?: o problema)?|funcionou(?: agora)?|(?:o problema )?foi resolvido|ficou esclarecido|(?:a minha |minha )?duvida (?:foi )?esclarecida|deu certo)(?:[, ]+(?:muito )?obrigad[oa])?)$/.test(s);
}
const delivered=(m:ChatMessage)=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&Boolean(m.providerMessageId)&&["delivered","read"].includes(m.deliveryStatus||"");
type Page={channel:InboxWhatsAppChannel;items:readonly ChatConversation[];partial:boolean};
export function iaResolutionEvidence(company:string,pages:readonly Page[],state:ActionState|null,days:1|7,now=new Date()){
 const until=now.getTime(),since=until-days*86400000,inPeriod=(v:unknown)=>time(v)>=since&&time(v)<=until;
 const aggregate=blank(),channels=pages.map(page=>{
  const groups=new Map<string,ChatConversation[]>(),accounts=new Map<string,Counts>(),unattributed=blank();
  for(const c of page.items){if(c.companyId!==company||(c.channelId??"principal")!==page.channel||!c.messages.some(m=>m.direction==="in"&&inPeriod(m.at)))continue;
   const rows=groups.get(c.phone)||[];rows.push(c);groups.set(c.phone,rows);}
  for(const rows of groups.values()){
   const c=rows[0],turns=c.messages.filter(m=>(m.direction==="in"||m.direction==="out")&&inPeriod(m.at));
   const last=turns.findLast(m=>m.direction==="in")!,origin=last.origin;
   const verified=rows.length===1&&Boolean(origin?.accountNumber&&/^[1-9]\d{9,14}$/.test(origin.accountNumber)&&origin.instance&&origin.channel===page.channel)&&turns.every(m=>m.origin?.accountNumber===origin?.accountNumber&&m.origin?.instance===origin?.instance&&m.origin?.channel===page.channel&&!m.hiddenLocally&&!m.editedAt)&&new Set(turns.map(m=>m.direction+":"+m.id)).size===turns.length&&turns.every((m,i)=>i===0||time(m.at)>=time(turns[i-1].at));
   const key=verified?JSON.stringify([origin?.accountNumber,origin?.instance]):"";
   const counts=key?(accounts.get(key)||blank()):unattributed;if(key)accounts.set(key,counts);counts.total++;
   if(!verified){counts.unverified++;continue;}
   const triage=turns.filter(m=>m.direction==="in").map(m=>localTriage(m.text));
   if(c.optOut||c.intake?.urgent||triage.some(t=>t.optOut||t.urgent)){counts.exceptions++;continue;}
   counts.eligible++;
   if(c.assignee||c.botPaused||c.technicalRelayOwner||c.assistantHandoffAt&&inPeriod(c.assistantHandoffAt)||triage.some(t=>t.complaint)||turns.some(m=>m.direction==="out"&&(m.actor!=="local-assistant"||m.assistantDisposition==="handoff"))){counts.human++;continue;}
   const i=turns.indexOf(last),prev=turns[i-1],request=turns[i-2];
   if(!last.mediaKind&&explicitResolution(last.text)&&prev&&request?.direction==="in"&&!request.mediaKind&&delivered(prev)&&prev.id==="local:"+request.id&&time(last.at)-time(prev.at)<=24*3600000){
    counts.resolvedByCustomer++;continue;
   }
   const replies=turns.slice(i+1).filter(m=>m.id==="local:"+last.id&&delivered(m));
   if(state&&replies.length===1&&replies[0].assistantReplyKey==="proar-ia:booked"&&c.orderId){
    const orders=state.serviceOrders.filter(o=>o.id===c.orderId),o=orders[0],customer=matchInboundCustomer(state.customers,c.phone);
    if(orders.length===1&&customer.status==="found"&&o.customerId===customer.customerId&&o.source==="ProAR IA"&&typeof o.autonomousOfferId==="string"&&o.id==="OS-CHAT-"+o.autonomousOfferId&&o.status==="Cliente confirmado"&&o.appointmentConfirmation==="Confirmado"&&replies[0].text.includes(String(o.id))){
     const belongs=page.channel==="principal"?(!o.autonomousOriginChannel||o.autonomousOriginChannel==="principal"):(o.autonomousOriginChannel===page.channel&&o.autonomousOriginAccount===origin?.accountNumber&&o.autonomousOriginInstance===origin?.instance);
     const rescheduled=typeof o.autonomousRescheduleOfferId==="string"&&o.appointmentScheduleRevision===o.autonomousRescheduleOfferId&&o.appointmentReplyMessageId===last.id&&inPeriod(o.appointmentConfirmedAt);
     const offer=rescheduled?o.autonomousRescheduleOfferId:o.autonomousOfferId;
     if(belongs&&(rescheduled||inPeriod(o.createdAt))&&c.messages.filter(m=>m.direction==="event"&&m.actor==="ProAR IA"&&m.id==="proar-ia-booking:"+offer&&inPeriod(m.at)&&(page.channel==="principal"||m.origin?.channel===page.channel&&m.origin.accountNumber===origin?.accountNumber&&m.origin.instance===origin?.instance)).length===1){counts.bookingVerified++;continue;}
    }
   }
   if(turns.some(m=>m.direction==="out"&&m.actor==="local-assistant"&&(/^blocked/.test(m.status||"")||["unknown","duplicate","failed"].includes(m.status||"")||m.deliveryStatus==="failed"||["processing","dispatching"].includes(m.status||"")&&until-time(m.at)>300000)))counts.deliveryReview++;
   else counts.awaiting++;
  }
  const counts=blank();for(const c of [unattributed,...accounts.values()])for(const k of Object.keys(counts) as (keyof Counts)[])counts[k]+=c[k];for(const k of Object.keys(counts) as (keyof Counts)[])aggregate[k]+=counts[k];
  return {channel:page.channel,partial:page.partial,counts,accounts:[...accounts].map(([key,v])=>({accountSuffix:String(JSON.parse(key)[0]).slice(-4),counts:v}))};
 });
 const partial=pages.some(p=>p.partial);
 // Unknown-origin rows are not silently removed from the denominator; the
 // conservative observed share counts them as unproven. No extrapolation.
 const denominator=aggregate.total-aggregate.exceptions,proven=aggregate.resolvedByCustomer+aggregate.bookingVerified;
 return {checkedAt:now.toISOString(),days,partial,counts:aggregate,channels,denominator,proven,observedPercent:!partial&&denominator?Math.round(proven/denominator*1000)/10:null,bookingDataAvailable:state!==null,notice:"Evidências observadas no histórico consultado; não representam toda a demanda nem comprovam a meta de 90%."};
}
