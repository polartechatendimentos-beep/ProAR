import {createHash} from "node:crypto";
import {crmQuoteFollowUpCandidates} from "./chatdesk-crm.ts";
import type {ActionState} from "./chatdesk-actions.ts";
import type {ChatConversation,ChatFollowUpTask} from "./chatdesk-local.ts";

const MAX_RECEIPTS=300;
type Candidate=ReturnType<typeof crmQuoteFollowUpCandidates>[number];
const RULE="crm-quote-no-reply-48h";
const keyFor=(candidate:Candidate)=>createHash("sha256").update(JSON.stringify([RULE,candidate.key,candidate.budgetId])).digest("hex");
const legacyId=(candidate:Candidate)=>`auto-48h-${candidate.key.slice(0,28)}`;
const alreadyRecorded=(chat:ChatConversation,candidate:Candidate)=>Boolean(
 chat.quoteFollowUpReceipts?.includes(keyFor(candidate))||
 (chat.followUpTask?.sourceRule===RULE&&chat.followUpTask.sourceKey===candidate.key)||
 chat.messages.some(event=>event.direction==="event"&&event.actor==="system-cron"&&[legacyId(candidate),`auto-48h-${keyFor(candidate)}`].includes(event.id))
);

export function nextQuoteFollowUp(state:ActionState,chat:ChatConversation,now:Date){
 return crmQuoteFollowUpCandidates(state,chat,now).find(candidate=>!alreadyRecorded(chat,candidate));
}

/** Must run inside changeChat's compare-and-set callback, with its most recent conversation. */
export function appendQuoteFollowUp(state:ActionState,chat:ChatConversation|null,expected:Candidate,companyId:string,phone:string,now:Date){
 if(!chat||chat.companyId!==companyId||chat.phone!==phone||chat.followUpTask?.status==="Pendente"||
    chat.messages.length>=1500||((chat.quoteFollowUpReceipts?.length??0)>=MAX_RECEIPTS))return null;
 if(!crmQuoteFollowUpCandidates(state,chat,now).some(candidate=>candidate.key===expected.key&&candidate.budgetId===expected.budgetId&&candidate.since===expected.since)
    ||alreadyRecorded(chat,expected))return null;
 const key=keyFor(expected),createdAt=now.toISOString(),dueAt=new Date(now.getTime()+86_400_000).toISOString();
 const note=`O orçamento ${expected.budgetId} está em negociação há pelo menos 48 horas, sem resposta nova registrada. Confira a validade e o histórico antes de preparar retorno.`;
 const followUpTask:ChatFollowUpTask={id:`auto-48h-${key}`,sourceKey:expected.key,sourceRule:RULE,dueAt,note,
  ownerUsername:chat.assignee||`team:${chat.sector}`,ownerName:chat.assignee||`Fila ${chat.sector}`,createdAt,status:"Pendente"};
 const event={id:followUpTask.id,direction:"event" as const,text:`Tarefa interna criada: ${note}`,at:createdAt,actor:"system-cron"};
 return {...chat,followUpTask,quoteFollowUpReceipts:[...(chat.quoteFollowUpReceipts||[]),key],updatedAt:createdAt,messages:[...chat.messages,event]};
}
