import type {ActionState} from "./chatdesk-actions.ts";
import {validTrackingId,validTrackingToken,serviceTrackingId,publicServiceProjection,matchesServiceProjection} from "./proar-service-tracking-proof.ts";
import {crmConversationOrigin} from "./proar-crm-evidence.ts";
import {latestChatInbound} from "./chatdesk-next-action.ts";
import {chatQueuePriority,type BusinessDay} from "./chatdesk-local.ts";
import {chatServiceLevel,type ServiceLevelSettings} from "./chatdesk-service-level.ts";
import {npsRecordId,summarizeNps,npsSurveyOpen} from "./service-order-nps.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import type {UnifiedSnapshot} from "./chatdesk-unified-scan.ts";
type Row=Record<string,unknown>;
type Source={channel:WhatsAppOrigin["channel"];origin?:WhatsAppOrigin|null;state:"unconfigured"|"unavailable"|"conflict"|"scanned";snapshot?:UnifiedSnapshot};
export function ownerAttendanceQueue(sources:Source[],companyId:string,now:Date,settings?:ServiceLevelSettings,hours?:BusinessDay[]){
 const contacts=new Set<string>(),seen=new Set<string>();
 let waiting=0,urgent=0,over30=0,slaUnknown=0,review=0,verified=0;
 const channels=sources.map(source=>{
  const {origin,snapshot}=source,number=origin?.accountNumber;
  let count=0,excluded=0,loaded=0;
  const conflict=Boolean(number&&sources.filter(s=>s.origin?.accountNumber===number).length!==1);
  if(conflict||source.state==="conflict")return {channel:source.channel,state:"conflict" as const,waiting:null,review:0,loaded:0};
  if(source.state!=="scanned"||!number||!snapshot||snapshot.channel!==source.channel||!snapshot.pages)return {channel:source.channel,state:source.state==="unconfigured"?"unconfigured" as const:"unavailable" as const,waiting:null,review:0,loaded:0};
  for(const chat of snapshot.items){
   const key=source.channel+":"+chat.phone;
   if(seen.has(key)||chat.companyId!==companyId||(chat.channelId||"principal")!==source.channel||!crmConversationOrigin(chat,origin)){excluded++;continue;}
   seen.add(key);loaded++;verified++;
   const priority=chatQueuePriority(chat,now.getTime()),inbound=latestChatInbound(chat);
   if(chat.optOut||!priority.waiting)continue;
   if(!inbound||!Number.isFinite(Date.parse(inbound.at))||Date.parse(inbound.at)>now.getTime()){excluded++;continue;}
   count++;waiting++;contacts.add(chat.phone);if(priority.urgent)urgent++;
   const level=settings&&hours?chatServiceLevel(chat,now.getTime(),settings,hours):null;
   if(level?.elapsedMinutes===null||!level)slaUnknown++;
   else if(level.elapsedMinutes>30)over30++;
  }
  review+=excluded;
  return {channel:source.channel,numberSuffix:number.slice(-4),state:snapshot.hasMore||snapshot.failed||snapshot.unstable||excluded?"partial" as const:"complete" as const,waiting:count,review:excluded,loaded};
 });
 const available=verified>0||channels.some(c=>c.state==="complete");
 return {available,complete:available&&channels.every(c=>c.state==="complete"||c.state==="unconfigured"),waiting:available?waiting:null,uniqueContacts:available?contacts.size:null,urgent:available?urgent:null,over30:available&&waiting>slaUnknown?over30:available&&waiting===0?0:null,slaUnknown,review,verified,channels};
}
export function ownerAttendanceNps(raw:unknown,companyId:string,now:Date){
 const month=now.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}).slice(0,7),unavailable={available:false,complete:false,month,review:0,count:0,average:null,score:null};
 if(!Array.isArray(raw))return unavailable;
 const rows=raw.slice(0,500) as Row[],ids=new Map<string,number>();
 for(const row of rows){const id=typeof row?.id==="string"?row.id:"";if(id)ids.set(id,(ids.get(id)||0)+1);}
 let review=0;const valid:{score:number}[]=[];
 for(const row of rows){
  const p=row?.payload as Row|undefined,id=row?.id,at=Date.parse(String(p?.answeredAt||""));
  if(!p||p.companyId!==companyId||typeof p.orderId!=="string"||!p.orderId||id!==npsRecordId(companyId,p.orderId)||ids.get(String(id))!==1||typeof p.score!=="number"||!Number.isInteger(p.score)||p.score<0||p.score>10||typeof p.answeredAt!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(p.answeredAt)||!Number.isFinite(at)||at>now.getTime()){review++;continue;}
  if(new Date(at).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}).slice(0,7)===month)valid.push({score:p.score});
 }
 const s=summarizeNps(valid);
 return {available:true,complete:raw.length<=500&&review===0,month,review,count:s.count,average:s.average,score:s.score};
}
export type OwnerAttendanceMetrics={checkedAt:string;queue:ReturnType<typeof ownerAttendanceQueue>;satisfaction:ReturnType<typeof ownerAttendanceNps>;coverage?:ReturnType<typeof ownerNpsCoverage>};

/** Current-month completion cohort; rates are only shown when the complete
 * denominator and answer source agree. Not a count of invitations sent. */
export function ownerNpsCoverage(state:unknown,snapshots:unknown,answers:unknown,company:string,now:Date){
 const month=now.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}).slice(0,7);
 const unavailable={available:false,complete:false,month,completed:null,enabled:null,answered:null,coveragePct:null,responsePct:null,review:0};
 const s=state as (ActionState&{_companyId?:string})|null;
 if(!s||s._companyId!==company||!Array.isArray(s.serviceOrders)||!validTrackingId(company))return unavailable;
 const rows=s.serviceOrders,counts=new Map<unknown,number>();
 for(const r of rows)counts.set(r?.id,(counts.get(r?.id)||0)+1);
 let review=0,completed=0,enabled=0,answered=0;
 const cohort:typeof rows=[];
 for(const o of rows){
  if(!o||typeof o!=="object"){review++;continue;}
  if(!/^(concluída|concluida)$/i.test(String(o.status||"").trim()))continue;
  const raw=o.checkOutAt,at=typeof raw==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(raw)?Date.parse(raw):NaN;
  if(!validTrackingId(o.id)||counts.get(o.id)!==1||!Number.isFinite(at)||at>now.getTime()){review++;continue;}
  if(new Date(at).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}).slice(0,7)!==month)continue;
  completed++;cohort.push(o);
 }
 if(!Array.isArray(snapshots)||!Array.isArray(answers)||snapshots.length>500||answers.length>500)return {...unavailable,available:true,completed,review:review+1};
 for(const o of cohort){
  if(!npsSurveyOpen(o)){if(o.npsEnabled!==false)review++;continue;}
  const proj=validTrackingToken(o.trackingToken)?publicServiceProjection(s,company,String(o.id),o.trackingToken):null;
  const linked=snapshots.filter(r=>r?.id===serviceTrackingId(company,String(o.id)));
  if(!proj||typeof o.clientSignature!=="string"||!o.clientSignature.trim()||linked.length!==1||!linked[0].payload||!matchesServiceProjection(linked[0].payload,proj)){review++;continue;}
  enabled++;
  const found=answers.filter(r=>r?.id===npsRecordId(company,o.id));
  if(!found.length)continue;
  const a=found[0]?.payload,at=typeof a?.answeredAt==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(a.answeredAt)?Date.parse(a.answeredAt):NaN;
  if(found.length!==1||!a||a.companyId!==company||a.orderId!==o.id||!Number.isInteger(a.score)||a.score<0||a.score>10||!Number.isFinite(at)||at<Date.parse(String(o.checkOutAt))||at>now.getTime()){review++;continue;}
  answered++;
 }
 const complete=review===0;
 return {available:true,complete,month,completed,enabled,answered,coveragePct:complete&&completed>0?Math.round(100*enabled/completed):null,responsePct:complete&&enabled>0?Math.round(100*answered/enabled):null,review};
}
