import type {ChatConversation,ChatMessage} from "./chatdesk-local";

const CLOSED="Concluído";
const REOPEN_WINDOW_MS=5*60_000;
type ReopenContext=Pick<ChatConversation,"stage"|"lastClosedAt"|"messages">;

function closureTime(chat:ReopenContext){
 if(chat.lastClosedAt!==undefined)return Date.parse(chat.lastClosedAt);
 // Before the structured clock existed, an operator closing a case wrote this
 // exact internal stage event. Do not use updatedAt: receipts/writes can move it.
 const legacy=chat.messages.findLast(message=>message.direction==="event"&&
  Boolean(message.actor)&&/^Etapa alterada para Concluído por .+\.$/.test(message.text));
 return legacy?Date.parse(legacy.at):NaN;
}

export function classifyClosedChatInbound(chat:ReopenContext,eventAt:string,receivedAt:number):"regular"|"historical"|"reopen"{
 const event=Date.parse(eventAt),closed=closureTime(chat);
 if(!Number.isFinite(event))return "historical";
 if(Number.isFinite(closed)&&event<=closed)return "historical";
 if(chat.stage!==CLOSED)return "regular";
 // The processing clock cannot substitute for a legacy closure with no proof.
 if(!Number.isFinite(closed)||!Number.isFinite(receivedAt)||event>receivedAt||receivedAt-event>REOPEN_WINDOW_MS)return "historical";
 return "reopen";
}

export function reopenChatForInbound(chat:ChatConversation){
 const closed=closureTime(chat);
 if(Number.isFinite(closed))chat.lastClosedAt=new Date(closed).toISOString();
 chat.stage=chat.assignee?"Em atendimento":"Novo contato";
}

export function recordChatInbound(chat:ChatConversation,message:ChatMessage,historical:boolean){
 if(historical){
  message={...message,historicalInbound:true};
  // Keep late packets visible in history without replacing the most recent
  // inbox turn used by queue priority and outstanding assistant reservations.
  const event=Date.parse(message.at);
  const before=chat.messages.findIndex(item=>Date.parse(item.at)>=event);
  if(before>=0){chat.messages.splice(before,0,message);return;}
 }
 chat.messages.push(message);
}
