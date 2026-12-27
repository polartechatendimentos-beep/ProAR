import type {ChatConversation} from "./chatdesk-local.ts";
import {learningQuestion} from "./proar-attendance-learning.ts";
/** Repeated demand after a delivered assistant reply is an improvement signal,
 * not a definitive diagnosis of failure. No customer text leaves this function. */
export function iaQuality(company:string,chats:readonly ChatConversation[],days:1|7,now=new Date()){
 const until=now.getTime(),since=until-days*86400000,seen=new Set<string>(),counts=new Map<string,number>();
 for(const chat of chats)if(chat.companyId===company&&(chat.channelId??"principal")==="principal")counts.set(chat.phone,(counts.get(chat.phone)??0)+1);
 let eligible=0,repeated=0,explicitUnresolved=0;
 for(const chat of chats){
  if(chat.companyId!==company||(chat.channelId??"principal")!=="principal"||chat.optOut||seen.has(chat.phone)||counts.get(chat.phone)!==1)continue;
  seen.add(chat.phone);
  const turns=chat.messages.filter(m=>(m.direction==="in"||m.direction==="out")&&Date.parse(m.at)>=since&&Date.parse(m.at)<=until);
  const origin=turns.at(-1)?.origin;
  if(!origin?.accountNumber||!origin.instance||turns.some(m=>m.origin?.accountNumber!==origin.accountNumber||m.origin?.channel!==origin.channel||m.origin?.instance!==origin.instance||m.hiddenLocally||m.editedAt)||new Set(turns.map(m=>m.direction+":"+m.id)).size!==turns.length)continue;
  let relevant=false,again=false,unresolved=false;
  for(let i=1;i<turns.length-1;i++){
   const previous=turns[i-1],answer=turns[i],next=turns[i+1];
   if(previous.direction!=="in"||answer.direction!=="out"||answer.actor!=="local-assistant"||answer.id!=="local:"+previous.id||answer.status!=="accepted"||!answer.providerMessageId||!["delivered","read"].includes(answer.deliveryStatus||"")||next.direction!=="in"||previous.mediaKind||next.mediaKind||Date.parse(next.at)-Date.parse(answer.at)>24*3600000||Date.parse(next.at)<Date.parse(answer.at))continue;
   relevant=true;
   const original=learningQuestion(previous.text),asked=learningQuestion(next.text);
   if(original.length>=8&&original===asked)again=true;
   if(/\b(?:nao entendi|nao respondeu|nao resolveu|nao era isso|continua com (?:o mesmo )?problema|resposta errada)\b/.test(asked))unresolved=true;
  }
  if(relevant)eligible++;if(again)repeated++;if(unresolved)explicitUnresolved++;
 }
 return {eligible,repeated,explicitUnresolved};
}
