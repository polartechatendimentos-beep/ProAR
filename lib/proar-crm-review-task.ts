import type {ChatConversation,ChatFollowUpTask} from "./chatdesk-local.ts";

type ReviewCandidate={hours:number;dueAt:string;anchorId:string;consentEvidenceId:string};
const phases=[2,24,72] as const;
const rule=(hours:number)=>"crm-quote-review-"+hours+"h";
const reviewId=(key:string,hours:number)=>"crm-review-"+key+"-"+hours+"h";
export function quoteReviewAlreadyRecorded(chat:ChatConversation,key:string,hours:number){
 const task=chat.followUpTask;
 return Boolean(task?.sourceKey===key&&(task.sourceRule===rule(hours)||task.sourceRule==="crm-quote-no-reply-48h")||chat.messages.some(m=>m.id===reviewId(key,hours)));
}
/** Pure task preparation. No delivery, no transport or ERP writes. */
export function prepareQuoteReviewTask(chat:ChatConversation,key:string,budgetId:string,candidate:ReviewCandidate,now:Date):ChatConversation|null{
 const {hours,dueAt,anchorId,consentEvidenceId}=candidate,ms=now.getTime();
 if(!/^[a-f0-9]{64}$/.test(key)||!/^#?[a-z0-9-]{1,96}$/i.test(budgetId)||!phases.some(h=>h===hours)||!Number.isFinite(ms)||!Number.isFinite(Date.parse(dueAt))||Date.parse(dueAt)>ms||!anchorId||!consentEvidenceId||chat.followUpTask?.status==="Pendente"||quoteReviewAlreadyRecorded(chat,key,hours)||chat.messages.length>=1500||chat.optOut||chat.botPaused||chat.assignee||chat.assistantHandoffAt||chat.stage==="Concluído")return null;
 const anchor=chat.messages.find(m=>m.id===anchorId&&m.direction==="out");
 if(!anchor?.origin?.accountNumber||!anchor.origin.instance||!anchor.providerMessageId||anchor.origin.channel!==(chat.channelId??"principal"))return null;
 const id=reviewId(key,hours),createdAt=now.toISOString();
 const note="Retorno de "+hours+"h do orçamento "+budgetId+". Confira a versão vigente e o consentimento; não há envio automático por esta tarefa.";
 const task:ChatFollowUpTask={id,sourceKey:key,sourceRule:rule(hours),dueAt,note,ownerUsername:"team:"+chat.sector,ownerName:"Fila "+chat.sector,createdAt,status:"Pendente",quoteReview:{budgetId,anchorId,consentEvidenceId,phase:hours,providerId:anchor.providerMessageId,account:anchor.origin.accountNumber,instance:anchor.origin.instance,channel:anchor.origin.channel}};
 return {...chat,followUpTask:task,updatedAt:createdAt,messages:[...chat.messages,{id,direction:"event",text:"Tarefa interna criada: "+note,at:createdAt,actor:"system-cron"}]};
}
/** Called on every persisted conversation change, so an inbound, opt-out,
 * assignment or ambiguous anchor cancels only this generated review task.
 * It never cancels manual tasks or removes chat history. */
export function cancelObsoleteQuoteReview(chat:ChatConversation,now=new Date()):ChatConversation{
 const task=chat.followUpTask,proof=task?.quoteReview;
 if(!task||task.status!=="Pendente"||!proof||task.sourceRule!==rule(proof.phase)||!phases.some(h=>h===proof.phase)||!Number.isFinite(now.getTime()))return chat;
 const anchor=chat.messages.findIndex(m=>m.id===proof.anchorId&&m.direction==="out"&&!m.hiddenLocally&&!m.editedAt&&m.status==="accepted"&&["delivered","read"].includes(m.deliveryStatus||"")&&m.providerMessageId===proof.providerId&&m.origin?.accountNumber===proof.account&&m.origin.instance===proof.instance&&m.origin.channel===proof.channel&&proof.channel===(chat.channelId??"principal"));
 const consent=chat.marketingConsent;
 const reason=chat.optOut||consent?.status!=="granted"||consent.evidenceId!==proof.consentEvidenceId?"Consentimento indisponível ou retirado":chat.assignee||chat.botPaused||chat.assistantHandoffAt||chat.stage==="Concluído"?"Atendimento assumido, pausado ou encerrado":anchor<0||chat.messages.filter(m=>m.id===proof.anchorId).length!==1?"Proposta original não confirmada":chat.messages.slice(anchor+1).some(m=>m.direction==="in")?"Cliente respondeu":chat.messages.slice(anchor+1).some(m=>m.direction==="out"&&(m.origin?.accountNumber!==proof.account||m.origin?.instance!==proof.instance||m.origin?.channel!==proof.channel||m.actor!=="local-assistant"||m.assistantReplyKey!=="proar-ia:relationship:quote"))?"Houve outro atendimento após a proposta":null;
 if(!reason)return chat;
 const at=now.toISOString(),eventId=task.id+":cancel";
 return {...chat,followUpTask:{...task,status:"Cancelada",completedAt:at,completedBy:"system-crm",cancelReason:reason},messages:chat.messages.length>=1500||chat.messages.some(m=>m.id===eventId)?chat.messages:[...chat.messages,{id:eventId,direction:"event",text:"Tarefa interna cancelada: "+reason+".",at,actor:"system-cron"}]};
}
