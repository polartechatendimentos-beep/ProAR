import {faqFingerprint,faqReviewFresh,type LearnedFaq} from "./proar-attendance-learning.ts";
import type {ActionState} from "./chatdesk-actions.ts";
export type KnowledgeEvent={id:string;action:"added"|"changed"|"paused"|"enabled"|"removed"|"reconfirmed";version:number;at:string;by:string;fingerprint:string};
const actions=["added","changed","paused","enabled","removed","reconfirmed"];
export function readKnowledgeEvents(raw:unknown):KnowledgeEvent[]{
 if(!Array.isArray(raw))return [];
 return raw.slice(-80).filter((v):v is KnowledgeEvent=>Boolean(v&&typeof v.id==="string"&&/^[A-Za-z0-9-]{1,80}$/.test(v.id)&&actions.includes(v.action)&&Number.isSafeInteger(v.version)&&v.version>=0&&Number.isFinite(Date.parse(v.at))&&typeof v.by==="string"&&v.by.length<=100&&/^[a-f0-9]{8}$/.test(v.fingerprint))).map(v=>({id:v.id,action:v.action,version:v.version,at:v.at,by:v.by,fingerprint:v.fingerprint}));
}
/** Only the authenticated settings writer stamps review. Caller metadata is
 * discarded. A legacy row remains unreviewed until an explicit refresh. */
export function mergeKnowledgeReview(previous:readonly LearnedFaq[],next:readonly LearnedFaq[],history:readonly KnowledgeEvent[],requestedIds:readonly string[],reviewer:string,now=new Date()){
 if(!reviewer.trim()||reviewer.length>100||!Number.isFinite(now.getTime()))throw Error("Revisor não confirmado.");
 const at=now.toISOString(),events=readKnowledgeEvents(history),add=(row:LearnedFaq,action:KnowledgeEvent["action"],version:number)=>events.push({id:row.id,action,version,at,by:reviewer,fingerprint:faqFingerprint(row)});
 const rows=next.map(value=>{
  const row={id:value.id,topic:value.topic,question:value.question,answer:value.answer,enabled:value.enabled};
  const old=previous.find(v=>v.id===row.id),version=old?.review?.version??0,changed=Boolean(old&&faqFingerprint(old)!==faqFingerprint(row)),requested=requestedIds.includes(row.id);
  if(!old||changed||requested){
   const revision=version+1;
   add(row,!old?"added":changed?"changed":"reconfirmed",revision);
   return {...row,review:{version:revision,reviewedAt:at,reviewedBy:reviewer,fingerprint:faqFingerprint(row)}};
  }
  if(old.enabled!==row.enabled){
   if(row.enabled&&!faqReviewFresh(old,now.getTime()))throw Error("Revise a resposta antes de ativar.");
   add(row,row.enabled?"enabled":"paused",version);
  }
  return {...row,...(old.review?{review:old.review}:{})};
 });
 for(const old of previous)if(!next.some(v=>v.id===old.id))add(old,"removed",old.review?.version??0);
 return {rows,history:events.slice(-80)};
}
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
export function knowledgeReadiness(profile:{learnedFaqs?:LearnedFaq[];catalog?:string[];knowledgeGovernance?:boolean;knowledgeHistory?:KnowledgeEvent[]}|undefined,state:ActionState|null,authorized:string[],now=new Date()){
 const faqs=profile?.learnedFaqs??[],services=state?.moduleRecords.Serviços;
 const reviewed=faqs.filter(row=>row.enabled&&faqReviewFresh(row,now.getTime())).length;
 const pending=faqs.filter(row=>row.enabled&&!faqReviewFresh(row,now.getTime())).length;
 const unmatched=Array.isArray(services)?(profile?.catalog??[]).filter(name=>services.filter(s=>norm(s.name)===norm(name)&&/^ativ[oa]$/.test(norm(s.status))).length!==1).length:null;
 const staleServices=Array.isArray(services)?authorized.filter(id=>services.filter(s=>s.id===id&&/^ativ[oa]$/.test(norm(s.status))).length!==1).length:null;
 return {governance:profile?.knowledgeGovernance===true,reviewed,pending,paused:faqs.filter(r=>!r.enabled).length,unmatched,staleServices,historyCount:profile?.knowledgeHistory?.length??0};
}
