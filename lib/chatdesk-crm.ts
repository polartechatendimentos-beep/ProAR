import {crmLossReason, type CrmLossReason} from "./chatdesk-crm-loss.ts";

export type {CrmLossReason} from "./chatdesk-crm-loss.ts";
import {createHash} from "node:crypto";
import {agendaDates,agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {actionPhone,chatBudgetPreviews,uniqueAppointmentCustomer,type ActionRow as Row,type ActionState} from "./chatdesk-actions.ts";
import {crmBudgetContext} from "./chatdesk-crm-budget-context.ts";
import {budgetVersion} from "./chatdesk-budget-version.ts";
import {isChatSnoozed} from "./chatdesk-next-action.ts";
import {detectChatIntents,type ChatActor,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";

const visitClock=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});

export type CrmStage="contact"|"qualified"|"draft"|"sent"|"approved"|"converted"|"closed";
export type CrmCapabilities={draft:boolean;convert:boolean;source:boolean};
type ProposalReplyKind="proposal"|"other"|"acceptance";
type ProposalReplyReview={kind:ProposalReplyKind;messageId:string;version:string;actor:string;reviewedAt:string;messageAt:string};
type ProposalReplyCandidate={id:string;at:string;text:string;kind?:ProposalReplyKind};
type CrmBusinessKind = "one-off"|"recurring";
export type CrmItem={
 key:string;phone:string;customerId:string|null;customerName:string;service:string;stage:CrmStage;source?:string;value?:number;
 history?:Array<{id:string;date:string;service:string;status:string;unit:string;equipment:string;pmocDue:string}>;followUpOverdue?:boolean; followUpPausedUntil?:string; proposalResponseAt?:string; proposalReview?:{version:string;candidates:ProposalReplyCandidate[];acceptanceCandidates:ProposalReplyCandidate[]}; stageReason?:string;
 nextActionDate?:string; nextActionDateLabel?:string; commercialOwner?:string; proposalDueThisWeek?:boolean; demandKind?:"first"|"additional";
 businessKind?:CrmBusinessKind; draftContext?:ReturnType<typeof crmBudgetContext>; draftContextVersion?:string;
 approvalVisitDays?:number; acceptanceEvidenceAt?:string;
 sentVersionCount?:number;budgetId?:string;orderId?:string;orderStatus?:string;nextAction?:string;canDraft?:boolean;canConvert?:boolean;canLose?:boolean;canReopen?:boolean;lossReason?:string;lossComment?:string;
};
type LossOrReopen = {action:"loss";phone:string;key:string;budgetId:string;reason:CrmLossReason;comment:string}
 | {action:"reopen";phone:string;key:string;budgetId:string};
export type CrmAction=LossOrReopen|{action:"reviewReply";phone:string;key:string;budgetId:string;version:string;messageId:string;kind:ProposalReplyKind}|{action:"draft";phone:string;key?:string;businessKind?:CrmBusinessKind;contextVersion?:string}|{action:"convert";phone:string;budgetId:string;key?:string}|{action:"source";phone:string;source:string};
export class CrmError extends Error {
 readonly status:number;
 constructor(message:string,status=409){super(message);this.status=status;}
}
const bounded=(value:unknown,max=120)=>typeof value==="string"?value.trim().slice(0,max):"";
const normal=(value:unknown)=>bounded(value,500).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const crmLeadSources=["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"] as const;
const leadSource=(value:unknown)=>crmLeadSources.find(source=>source===value);
const key=(parts:string[])=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const contextVersion=(context:ReturnType<typeof crmBudgetContext>)=>key([JSON.stringify(context)]);
const contactKey=(chat:ChatConversation)=>key([chat.companyId,chat.phone]);
const leadKey=(chat:ChatConversation,sourceId:string)=>key([chat.companyId,chat.phone,sourceId]);
const quotes=(state:ActionState)=>state.moduleRecords["Orçamentos"]||[];
const terminalQuote=(status:unknown)=>/^(convertid|cancelad|recusad|rejeitad|expirad)/.test(normal(status));
const customerApproved=(quote:Row)=>["aprovado","aceito pelo cliente","aprovado pelo cliente"].includes(normal(quote.status));
const released=(quote:Row)=>quote.approvalRequired!==true||normal(quote.approvalStatus)==="aprovado";
const activeQuote=(quote:Row,now:Date)=>typeof quote.endDate==="string"&&validAgendaDate(quote.endDate)&&quote.endDate>=agendaToday(now);
const commercialEligibility=(quote:Row,now:Date)=>customerApproved(quote)&&released(quote)&&activeQuote(quote,now);
const customerFor=(state:ActionState,chat:ChatConversation)=>{
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 return customer&&typeof customer.id==="string"&&bounded(customer.name)&&!/inativ|excluid|arquivad/.test(normal(customer.status))?customer:undefined;
};
export const canWriteCrmChat=(actor:ChatActor,chat:ChatConversation)=>actor.admin||(actor.canWrite&&actor.writeSectors.includes(chat.sector)&&(!chat.assignee||chat.assignee===actor.username));
const recordId=(value:unknown)=>typeof value==="string"&&/^[#a-z0-9][a-z0-9-]{0,95}$/i.test(value)?value:"";
export function parseCrmAction(body:unknown):CrmAction{
 if(!body||typeof body!=="object"||Array.isArray(body))throw new CrmError("Solicitação inválida.",400);
 const row=body as Row;
 if(typeof row.phone!=="string"||row.phone.length>28||!/^[+0-9 ()-]+$/.test(row.phone))throw new CrmError("Informe um telefone brasileiro com DDD.",400);
 let phone:string;
 try{phone=actionPhone(row.phone);}catch{throw new CrmError("Informe um telefone brasileiro com DDD.",400);}
 if(row.key!==undefined&&(typeof row.key!=="string"||!/^[a-f0-9]{64}$/.test(row.key)))throw new CrmError("Referência da oportunidade inválida.",400);
 const sourceKey=row.key as string|undefined;
 if(row.action==="source"){
  const source=bounded(row.source,32);
  if(!leadSource(source))throw new CrmError("Selecione uma origem válida.",400);
  return {action:"source",phone,source};
 }
 if(row.action==="draft"){
  if(row.businessKind!==undefined&&row.businessKind!=="recurring"&&row.businessKind!=="one-off")
   throw new CrmError("Selecione um tipo de oportunidade válido.",400);
  if(row.contextVersion!==undefined&&(typeof row.contextVersion!=="string"||!/^[a-f0-9]{64}$/.test(row.contextVersion)))
   throw new CrmError("Referência dos dados do atendimento inválida.",400);
  return {action:"draft",phone,key:sourceKey,businessKind:row.businessKind,contextVersion:row.contextVersion};
 }
 if(row.action==="reviewReply"&&sourceKey&&recordId(row.budgetId)&&typeof row.version==="string"
  &&/^[a-f0-9]{64}$/.test(row.version)&&typeof row.messageId==="string"&&row.messageId.length>0&&row.messageId.length<=220
  &&(row.kind==="proposal"||row.kind==="other"||row.kind==="acceptance")){
  return {action:"reviewReply",phone,key:sourceKey,budgetId:String(row.budgetId),version:row.version,messageId:row.messageId,kind:row.kind};
 }
 if((row.action==="loss"||row.action==="reopen")&&sourceKey&&recordId(row.budgetId)){
  const budgetId=String(row.budgetId);
  if(row.action==="reopen")return {action:"reopen",phone,key:sourceKey,budgetId};
  const reason=crmLossReason(row.reason);
  const comment=typeof row.comment==="string"?row.comment.trim():"";
  if(!reason||comment.length>600||(reason==="Outro"&&!comment))throw new CrmError("Selecione o motivo e informe um comentário de até 600 caracteres.",400);
  return {action:"loss",phone,key:sourceKey,budgetId,reason,comment};
 }
 if(row.action==="convert"&&recordId(row.budgetId))return {action:"convert",phone,budgetId:String(row.budgetId),key:sourceKey};
 throw new CrmError("Ação ou orçamento inválido.",400);
}

function knownService(message:ChatMessage):{service:string;explicit:boolean;separate:boolean}|null{
 if(message.direction!=="in"||!bounded(message.id,220)||!Number.isFinite(Date.parse(message.at)))return null;
 const text=normal(message.text),intents=detectChatIntents(text);
 if(intents.includes("Licitação")||(intents.includes("Instalação")&&intents.includes("Manutenção")))return null;
 const service=/\b(?:remocao|desinstalacao|retirada do aparelho)\b/.test(text)?"Remoção":
  /\b(?:higienizacao|limpeza do ar)\b/.test(text)?"Higienização":
  /\bpmoc\b/.test(text)?"PMOC":
  intents.includes("Instalação")?"Instalação":intents.includes("Manutenção")?"Avaliação técnica":"";
 if(!service)return null;
 return {service,explicit:intents.includes("Orçamento"),separate:/\b(?:novo orcamento|outro orcamento|outra visita|segundo aparelho|outro aparelho|outra unidade)\b/.test(text)};
}
const sourceMessages=(chat:ChatConversation)=>chat.messages.flatMap(message=>{
 const demand=knownService(message);
 return demand?[{...demand,message,id:leadKey(chat,message.id)}]:[];
}).sort((a,b)=>Date.parse(a.message.at)-Date.parse(b.message.at));
function demandBudgetContext(chat:ChatConversation, source:ReturnType<typeof sourceMessages>[number], now:Date){
 const started=Date.parse(source.message.at);
 const next=sourceMessages(chat).find(item=>Date.parse(item.message.at)>started&&item.explicit
  &&(item.separate||item.service!==source.service));
 return crmBudgetContext(chat.messages,source.message,source.service,next?Date.parse(next.message.at):Infinity,now);
}
const linkedQuotes=(state:ActionState,chat:ChatConversation,customer:Row)=>quotes(state)
 .filter(quote=>quote.crmContactKey===contactKey(chat)&&quote.customerId===customer.id&&typeof quote.crmSourceEventId==="string"
  &&quote.crmLeadKey===leadKey(chat,quote.crmSourceEventId)&&recordId(quote.id))
 .sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
function linkedOrder(state:ActionState,quote:Row,customer:Row){
 const matches=state.serviceOrders.filter(order=>order.sourceBudgetId===quote.id);
 if(matches.length===1&&matches[0].customerId===customer.id&&recordId(matches[0].id))return matches[0];
 return undefined;
}
const explicitChatOrder=(state:ActionState,chat:ChatConversation,customer?:Row)=>customer&&chat.orderId
 ?state.serviceOrders.find(order=>order.id===chat.orderId&&order.customerId===customer.id&&recordId(order.id)):undefined;
const rowBase=(state:ActionState,chat:ChatConversation,customer?:Row)=>({
 phone:chat.phone,customerId:customer?String(customer.id):null,customerName:bounded(customer?.name)||bounded(chat.name)||"Contato do WhatsApp",
 source:leadSource(chat.source)||"WhatsApp",
 history:customer?state.serviceOrders.filter(order=>order.customerId===customer.id&&recordId(order.id)).map(order=>{
  const pmoc=order.pmoc&&typeof order.pmoc==="object"?order.pmoc as Row:{};
  const executions=Array.isArray(order.pmocExecutions)?order.pmocExecutions as Row[]:[];
  const nextPmoc=[bounded(pmoc.reviewDate,20),...executions.map(item=>bounded(item.nextMaintenanceDate,20))].filter(validAgendaDate).sort()[0]||"";
  return {id:String(order.id),date:bounded(order.date||order.createdAt,40),service:bounded(order.service,180),status:bounded(order.status,80),unit:bounded(order.unit||order.sector||order.room,100),equipment:bounded(order.equipment||order.equipmentModel||order.model,100),pmocDue:nextPmoc};
 }).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,4):[]
});
function availableDemand(chat:ChatConversation,existing:Row[],state:ActionState,customer?:Row){
 const sources=sourceMessages(chat);
 if(!existing.length)return sources[0];
 const latest=existing[0];
 if(!(terminalQuote(latest.status)||(customer&&linkedOrder(state,latest,customer))))return undefined;
 const boundary=Date.parse(String(latest.createdAt||""));
 if(!Number.isFinite(boundary))return undefined;
 return sources.find(source=>source.explicit&&(source.separate||normal(source.service)!==normal(latest.crmService))&&Date.parse(source.message.at)>boundary
   &&!existing.some(quote=>quote.crmLeadKey===source.id));
}
const lostQuote=(quote:Row)=>/^(recusad|rejeitad)/.test(normal(quote.status));
const hasConversion=(state:ActionState,budgetId:unknown)=>state.serviceOrders.some(order=>order.sourceBudgetId===budgetId)
 || (state.moduleRecords.Vendas||[]).some(sale=>sale.sourceBudgetId===budgetId);
function quoteStage(quote:Row,order:Row|undefined):CrmStage {
 if(order||/^convertid/.test(normal(quote.status)))return "converted";
 if(terminalQuote(quote.status))return "closed";
 if(customerApproved(quote))return "approved";
 return /^(enviado|em negociacao|aguardando retorno)$/.test(normal(quote.status))?"sent":"draft";
}

function proposalReplies(chat:ChatConversation,quote:Row,version:string,now:Date) {
 const upper=now.getTime();
 const sends=chat.messages.filter(message=>message.direction==="out"&&message.budgetDocument?.id===quote.id
  &&message.budgetDocument?.version===version&&message.status==="accepted"&&message.deliveryStatus!=="failed"
  &&message.providerMessageId&&Date.parse(message.dispatchAt||message.at)<=upper);
 // Older quotes may have been sent outside the archived PDF flow.
 const lower=sends.length?Math.max(...sends.map(message=>Date.parse(message.dispatchAt||message.at)))
  :Date.parse(String(quote.updatedAt||quote.createdAt||""));
 const sentIds=new Set(sends.map(message=>message.providerMessageId));
 const reviews=proposalReplyReviews(quote,version);
 const messages=chat.messages.filter(message=>message.direction==="in"&&message.id.length<=220
  &&Date.parse(message.at)>=lower&&Date.parse(message.at)<=upper)
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const quoted=messages.find(message=>message.replyToId&&sentIds.has(message.replyToId));
 const reviewedAt=reviews.filter(review=>review.kind!=="other"&&Date.parse(review.messageAt)>=lower&&Date.parse(review.messageAt)<=upper)
  .map(review=>review.messageAt);
 const responseAt=[...reviewedAt,...(quoted?[quoted.at]:[])].sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
 const candidates=messages.filter(message=>!message.replyToId||!sentIds.has(message.replyToId)).slice(0,8)
  .map(message=>({id:message.id,at:message.at,text:bounded(message.text,160)||"Mensagem sem texto",
   kind:reviews.find(review=>review.messageId===message.id)?.kind}));
 const acceptanceCandidates = messages.filter(message => bounded(message.text,160) &&
  sends.some(sent => Date.parse(sent.dispatchAt || sent.at) <= Date.parse(message.at)) &&
  (!message.replyToId || sentIds.has(message.replyToId))).slice(0,8)
  .map(message=>({id:message.id,at:message.at,text:bounded(message.text,160)}));
 return {responseAt,candidates,acceptanceCandidates};
}

function proposalReplyReviews(quote:Row,version:string):ProposalReplyReview[] {
 return Array.isArray(quote.crmReplyReviews)?quote.crmReplyReviews.filter((review):review is ProposalReplyReview=>
  Boolean(review&&review.version===version&&typeof review.messageId==="string"&&["proposal","other","acceptance"].includes(review.kind))):[];
}

function recordedAcceptance(quote: Row): ProposalReplyReview | undefined {
 return Array.isArray(quote.crmReplyReviews) ? quote.crmReplyReviews.find(review => review?.kind === "acceptance") : undefined;
}

export function completeAnsweredCrmFollowUp(state:ActionState,chat:ChatConversation,now:Date):ChatConversation|null {
 const task=chat.followUpTask;
 if(task?.sourceRule!=="crm-quote-no-reply-48h"||task.status!=="Pendente")return null;
 const item=crmItemsForChat(state,chat,{draft:false,convert:false,source:false},now)
  .find(item=>item.key===task.sourceKey&&item.proposalResponseAt);
 if(!item)return null;
 const at=now.toISOString();
 return {...chat,followUpTask:{...task,status:"Concluída",completedAt:at,completedBy:"system-cron"},
  messages:chat.messages.length>=1500?chat.messages:[...chat.messages,{id:task.id+"-answered",direction:"event",at,actor:"system-cron",
   text:"Retorno do orçamento "+item.budgetId+" concluído após resposta vinculada à proposta."}]};
}

export function crmItemsForChat(state:ActionState,chat:ChatConversation,caps:CrmCapabilities,now=new Date()):CrmItem[]{
 const customer=customerFor(state,chat),base=rowBase(state,chat,customer);
 const existing=customer?linkedQuotes(state,chat,customer):[];
 const newDemand=availableDemand(chat,existing,state,customer);
 const sentVersions = new Map<string,Set<string>>();
 for (const message of chat.messages) {
  const document = message.budgetDocument;
  if (message.direction !== "out" || message.status !== "accepted" || message.deliveryStatus === "failed" ||
      !message.providerMessageId || !document || !/^[0-9a-f]{64}$/.test(document.version) ||
      !(Date.parse(message.dispatchAt || message.at) <= now.getTime())) continue;
  const versions = sentVersions.get(document.id) ?? new Set<string>();
  versions.add(document.version);
  sentVersions.set(document.id,versions);
 }

 const budgetVersions=new Map((existing.length?chatBudgetPreviews(state,chat.phone):[]).map(budget=>[budget.id,budgetVersion(budget)]));
 const today=agendaToday(now);
 const weekEnd=agendaDates(today,"Semana").at(-1) || today;
 const rows:CrmItem[]=existing.slice(0,5).map(quote=>{
  const order=linkedOrder(state,quote,customer!);
  const stage=quoteStage(quote,order);
  const sentAt=Date.parse(String(quote.updatedAt||quote.createdAt||""));
  const version=budgetVersions.get(String(quote.id));
  const acceptance = recordedAcceptance(quote);
  const canConvert=caps.convert&&stage==="approved"&&commercialEligibility(quote,now)&&!chat.optOut&&(!acceptance||acceptance.version===version);
  const replies=version?proposalReplies(chat,quote,version,now):undefined;
  const proposalResponseAt=replies?.responseAt;
  const proposalReview=caps.draft&&stage==="sent"&&version&&replies&&(replies.candidates.length||replies.acceptanceCandidates.length)
   ?{version,candidates:replies.candidates,acceptanceCandidates:released(quote)&&activeQuote(quote,now)&&!chat.optOut?replies.acceptanceCandidates:[]}:undefined;
  const followUpPausedUntil=stage==="sent" && !chat.optOut && isChatSnoozed(chat,now.getTime()) ? chat.snoozedUntil : undefined;
  const followUpOverdue=!proposalResponseAt&&!chat.optOut&&!followUpPausedUntil&&stage==="sent"&&Number.isFinite(sentAt)&&now.getTime()-sentAt>=48*60*60*1000;
  const nextAction=stage==="draft"?"Completar itens e valores no orçamento.":stage==="sent"?(chat.optOut?"Contato solicitou interrupção.":proposalResponseAt?"Revisar a resposta recebida sobre a proposta.":followUpPausedUntil?"Retorno em pausa até o prazo registrado.":followUpOverdue?"Orçamento em negociação sem atualização há mais de 48 horas. Confira a resposta do cliente antes de preparar retorno.":"Acompanhar o retorno do orçamento.") :
   stage==="approved"?(canConvert?"Abrir OS sem reservar horário.":"Confira validade, alçada e permissões."):order?"Acompanhar a OS no ProAR.":undefined;
  const proposalValidity=typeof quote.endDate==="string" && validAgendaDate(quote.endDate) ? quote.endDate : undefined;
  const proposalDueThisWeek=stage==="sent" && !!proposalValidity && proposalValidity>=today && proposalValidity<=weekEnd;
  const visitDate=typeof order?.date==="string" && validAgendaDate(order.date)
    && !/conclu|cancel|finaliz|encerr/.test(normal(order.status)) && order.date>=today ? order.date : undefined;
  const acceptedAt=Date.parse(String(order?.crmAcceptedMessageAt || ""));
  const scheduledDay=order?.date;
  const scheduledTime=order?.time;
  const hasVisit=typeof scheduledDay==="string" && validAgendaDate(scheduledDay) &&
    typeof scheduledTime==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime) &&
    !/cancel/.test(normal(order?.status));
  const acceptedDay=Number.isFinite(acceptedAt) && acceptedAt<=now.getTime() ? agendaToday(new Date(acceptedAt)) : undefined;
  const elapsedDays=hasVisit && acceptedDay && (scheduledDay>acceptedDay || (scheduledDay===acceptedDay && scheduledTime>=visitClock.format(acceptedAt)))
    ? (Date.parse(scheduledDay+"T00:00:00Z")-Date.parse(acceptedDay+"T00:00:00Z"))/86400000 : undefined;
  const nextActionDate=visitDate || (stage==="sent" || stage==="approved" ? proposalValidity : undefined);
  const nextActionDateLabel=visitDate ? "Visita agendada" : nextActionDate ? "Validade da proposta" : undefined;
  const stageReason=order ? "OS registrada e vinculada ao orçamento."
   : "Situação registrada no orçamento · "+(bounded(quote.status,80) || "Em elaboração");
  const canManage=caps.draft&&!hasConversion(state,quote.id);
  const canLose=canManage&&stage==="sent";
  const canReopen=canManage&&lostQuote(quote)&&!chat.optOut&&existing[0]?.id===quote.id;
  return {...base,approvalVisitDays:elapsedDays!==undefined && elapsedDays>=0 ? elapsedDays : undefined,sentVersionCount:sentVersions.get(String(quote.id))?.size ?? 0,acceptanceEvidenceAt:acceptance?.version===version?acceptance?.messageAt:undefined,businessKind:quote.crmBusinessKind==="recurring"||quote.crmBusinessKind==="one-off"?quote.crmBusinessKind:undefined,canLose,canReopen,lossReason:bounded(quote.crmLossReason,80)||undefined,
   lossComment:bounded(quote.crmLossComment,600)||undefined,source:leadSource(quote.crmSourceChannel)||base.source,key:String(quote.crmLeadKey),service:bounded(quote.crmService),stage,value:typeof quote.value==="number"&&Number.isFinite(quote.value)?quote.value:undefined,budgetId:String(quote.id),orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,nextAction,nextActionDate,nextActionDateLabel,commercialOwner:bounded(quote.seller),proposalDueThisWeek,followUpOverdue,followUpPausedUntil,proposalResponseAt,proposalReview,stageReason,canConvert};
 });
 if(newDemand&&(!rows.length||!chat.optOut)){
  const draftContext=caps.draft&&customer?demandBudgetContext(chat,newDemand,now):undefined;
  rows.push({...base,key:newDemand.id,service:newDemand.service,stage:"qualified", demandKind:existing.length?"additional":"first",draftContext,draftContextVersion:draftContext?contextVersion(draftContext):undefined,canDraft:Boolean(customer&&caps.draft&&!chat.optOut),
   nextAction:!customer?"Confira se o telefone pertence a um único cliente ativo no ProAR.":chat.optOut?"Contato solicitou interrupção.":"Criar rascunho interno, sem preço nem envio."});
 }
 if(!rows.length){
  const order=explicitChatOrder(state,chat,customer);
  rows.push({...base,key:contactKey(chat),service:bounded(order?.service)||bounded(chat.intake?.service),stage:order?"converted":chat.stage==="Concluído"?"closed":"contact",
   nextActionDate:order && typeof order.date==="string" && validAgendaDate(order.date) && order.date>=today && !/conclu|cancel|finaliz|encerr/.test(normal(order.status)) ? order.date : undefined,
   nextActionDateLabel:"Visita agendada",orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,nextAction:order?"Acompanhar a OS vinculada.":"Aguardando uma solicitação de serviço identificável."});
 }
 return rows;
}

type Prepared={next:ActionState;budgetId:string;orderId?:string;replay:boolean;loss?:{reason:string;comment:string};reopenedFrom?:string;replyReview?:ProposalReplyReview;draft?:{businessKind?:CrmBusinessKind;context:ReturnType<typeof crmBudgetContext>}};
export function prepareCrmAction(state:ActionState,chat:ChatConversation,action:CrmAction,now=new Date(),actor=""):Prepared{
 if(action.action==="source")throw new CrmError("A origem é salva no atendimento, sem alterar o ERP.");
 if(action.phone!==chat.phone)throw new CrmError("Conversa não encontrada.",404);
 const customer=customerFor(state,chat);
 if(!customer)throw new CrmError("Vincule o WhatsApp a um único cadastro ativo no ProAR antes de continuar.");
 const previous=linkedQuotes(state,chat,customer);
 if(action.action==="draft"){
  const replay=action.key?previous.find(quote=>quote.crmLeadKey===action.key):previous[0];
  if(replay)return {next:state,budgetId:String(replay.id),replay:true};
  if(chat.optOut)throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
  const source=availableDemand(chat,previous,state,customer);
  if(!source||action.key&&source.id!==action.key)throw new CrmError("A conversa mudou ou não há uma nova solicitação de serviço identificável. Atualize a fila.");
  // A second request on this contact requires the distinct opportunity selected by the operator.
  if(previous.length&&!action.key)throw new CrmError("Selecione a nova oportunidade antes de criar outro rascunho.");
  const budgetId="ORC-CRM-"+source.id.slice(0,24).toUpperCase();
  if(quotes(state).some(quote=>quote.id===budgetId))throw new CrmError("Já existe uma referência para esta oportunidade. Confira a base.");
  const date=agendaToday(now);
  const context=demandBudgetContext(chat,source,now);
  if(action.contextVersion&&action.contextVersion!==contextVersion(context))
   throw new CrmError("Os dados do atendimento mudaram. Feche a confirmação e revise o cartão atualizado.");
  const budget={id:budgetId,name:"Orçamento • "+bounded(customer.name),client:bounded(customer.name),customerId:customer.id,
   status:"Em elaboração",category:"Produtos e serviços",description:"Rascunho interno do Atendimento. Revise o serviço, os itens e os valores no módulo Orçamentos.",
   reference:"Atendimento • "+source.service,purchaseItems:[],date,createdAt:now.toISOString(),
   crmContactKey:contactKey(chat),crmLeadKey:source.id,crmSourceEventId:source.message.id,crmService:source.service,crmSourceChannel:leadSource(chat.source)||"WhatsApp",crmBusinessKind:action.businessKind,crmDraftContext:context};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":[budget,...quotes(state)]}},budgetId,replay:false,draft:{businessKind:action.businessKind,context}};
 }
 const quote=previous.find(row=>row.id===action.budgetId&&(!action.key||row.crmLeadKey===action.key));
 if(!quote)throw new CrmError("Orçamento não vinculado a esta conversa.",404);
 const budgetId=String(quote.id);
 if(action.action==="reviewReply"){
  const budget=chatBudgetPreviews(state,chat.phone).find(item=>item.id===budgetId);
  if(!budget||budgetVersion(budget)!==action.version||hasConversion(state,budgetId))
   throw new CrmError("A proposta mudou ou foi encerrada. Atualize o funil.");
  const reviews=proposalReplyReviews(quote,action.version);
  const previousReview=reviews.find(review=>review.messageId===action.messageId);
  if(action.kind==="acceptance"&&previousReview?.kind==="acceptance"&&customerApproved(quote))
   return {next:state,budgetId,replay:true,replyReview:previousReview};
  if(quoteStage(quote,undefined)!=="sent" || (action.kind==="acceptance"&&(chat.optOut||!released(quote)||!activeQuote(quote,now))))
   throw new CrmError("A proposta mudou ou foi encerrada. Atualize o funil.");
  const replies=proposalReplies(chat,quote,action.version,now);
  const candidates=action.kind==="acceptance"?replies.acceptanceCandidates:replies.candidates;
  const candidate=candidates.find(message=>message.id===action.messageId);
  if(!candidate)
   throw new CrmError("A mensagem não está disponível para classificar nesta proposta.");
  if(previousReview?.kind===action.kind)return {next:state,budgetId,replay:true,replyReview:previousReview};
  const replyReview={kind:action.kind,version:action.version,messageId:action.messageId,messageAt:candidate.at,actor,reviewedAt:now.toISOString()};
  const history: ProposalReplyReview[] = Array.isArray(quote.crmReplyReviews) ? quote.crmReplyReviews : [];
  const updated={...quote,...(action.kind==="acceptance"?{status:"Aprovado"}:{}),crmReplyReviews:[replyReview,
   ...history.filter(review=>review&&(review.version!==action.version||review.messageId!==action.messageId))].slice(0,100)};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":quotes(state).map(row=>row===quote?updated:row)}},
   budgetId,replay:false,replyReview};
 }
 if(action.action==="loss"){
  const loss={reason:action.reason,comment:action.comment};
  if(lostQuote(quote)){
   if(quote.crmLossReason===loss.reason&&(quote.crmLossComment||"")===loss.comment)return {next:state,budgetId,replay:true,loss};
   throw new CrmError("Já existe uma recusa registrada para esta proposta.");
  }
  if(hasConversion(state,budgetId)||quoteStage(quote,undefined)!=="sent")throw new CrmError("A recusa só pode ser registrada para uma proposta enviada e ainda em negociação.");
  const updated={...quote,status:"Recusado",crmLossReason:loss.reason,crmLossComment:loss.comment,crmLossAt:now.toISOString(),crmLossBy:actor};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":quotes(state).map(row=>row===quote?updated:row)}},budgetId,replay:false,loss};
 }
 if(action.action==="reopen"){
  const sourceId="reopen:"+budgetId;
  const newKey=leadKey(chat,sourceId);
  const existing=previous.find(row=>row.crmLeadKey===newKey&&row.crmReopenedFrom===budgetId);
  if(existing)return {next:state,budgetId:String(existing.id),reopenedFrom:budgetId,replay:true};
  if(chat.optOut||!lostQuote(quote)||hasConversion(state,budgetId)||previous[0]?.id!==budgetId)throw new CrmError("Confira a proposta perdida mais recente antes de recuperar a oportunidade.");
  const newId="ORC-CRM-"+newKey.slice(0,24).toUpperCase();
  if(quotes(state).some(row=>row.id===newId))throw new CrmError("Já existe uma referência de recuperação. Confira a base.");
  const reopened={id:newId,name:"Orçamento • "+bounded(customer.name),client:bounded(customer.name),customerId:customer.id,
   status:"Em elaboração",category:"Produtos e serviços",description:"Rascunho recuperado pelo Atendimento. Revise itens, valores e condições comerciais.",
   reference:"Recuperação de "+budgetId,purchaseItems:[],date:agendaToday(now),createdAt:now.toISOString(),
   crmContactKey:contactKey(chat),crmLeadKey:newKey,crmSourceEventId:sourceId,crmService:bounded(quote.crmService),
   crmSourceChannel:leadSource(quote.crmSourceChannel),crmReopenedFrom:budgetId,crmReopenedBy:actor,crmBusinessKind:quote.crmBusinessKind};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":[reopened,...quotes(state)]}},budgetId:newId,reopenedFrom:budgetId,replay:false};
 }
 const prior=linkedOrder(state,quote,customer);
 if(prior)return {next:state,budgetId,orderId:String(prior.id),replay:true};
 if(state.serviceOrders.some(order=>order.sourceBudgetId===budgetId)||(state.moduleRecords.Vendas||[]).some(sale=>sale.sourceBudgetId===budgetId)||terminalQuote(quote.status))throw new CrmError("O orçamento já foi convertido ou encerrado. Confira o registro no ERP.");
 if(chat.optOut)throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
 if(!commercialEligibility(quote,now))throw new CrmError("É necessário o aceite explícito do cliente, orçamento vigente e alçada aprovada quando aplicável.");
 const acceptance = recordedAcceptance(quote);
 if(acceptance){
  const budget=chatBudgetPreviews(state,chat.phone).find(item=>item.id===budgetId);
  if(!budget||budgetVersion(budget)!==acceptance.version)throw new CrmError("A revisão aprovada mudou. Registre um novo aceite antes de abrir a OS.");
 }
 if(typeof quote.value!=="number"||!Number.isFinite(quote.value)||quote.value<0||!Array.isArray(quote.purchaseItems))throw new CrmError("Revise os itens e o valor aprovado antes de abrir a OS.");
 const items=quote.purchaseItems.filter(row=>row&&typeof row==="object"&&row.kind!=="Custo adicional"&&!(row.kind==="Serviço"&&row.optional===true));
 if(!items.length||items.length>150||!items.some(item=>item.kind==="Serviço")||items.some(item=>!["Serviço","Produto"].includes(item.kind)
  ||!bounded(item.description,180)||!bounded(item.productId||item.id,120)||!Number.isFinite(item.quantity)||item.quantity<=0))throw new CrmError("Revise os itens aprovados. O orçamento deve conter um serviço válido.");
 const structureIds=[quote.structureId,quote.unitId,quote.sectorId,quote.roomId].filter(Boolean);
 const structures=state.moduleRecords["Unidades e setores"]||[];
 if(structureIds.some(id=>!structures.some(row=>row.id===id&&(row.customerId===customer.id||(!row.customerId&&row.client===customer.name)))))throw new CrmError("Confira a unidade do orçamento antes de abrir a OS.");
 const location=structures.find(row=>row.id===(quote.roomId||quote.sectorId||quote.structureId||quote.unitId));
 const sequence=state.serviceOrders.reduce((max,row)=>{
  const match=String(row.id).match(/^#?OS-(\d+)$/i),number=match?Number(match[1]):0;
  return Number.isSafeInteger(number)?Math.max(max,number):max;
 },15499)+1;
 if(!Number.isSafeInteger(sequence))throw new CrmError("Confira a sequência de OS da empresa.");
 const orderId=`#OS-${String(sequence).padStart(5,"0")}`;
 const order={id:orderId,sourceBudgetId:budgetId,...(acceptance?{crmAcceptedMessageAt:acceptance.messageAt}:{}),customerId:customer.id,client:bounded(customer.name),
  service:items.filter(item=>item.kind==="Serviço").map(item=>bounded(item.description,120)).join(", ").slice(0,250),status:"Aberta",tone:"blue",
  unit:bounded(quote.unit)||bounded(location?.name)||"Unidade principal",structureId:quote.structureId,unitId:quote.unitId,sector:quote.sector,sectorId:quote.sectorId,room:quote.room,roomId:quote.roomId,
  address:location?bounded(location.address,240):bounded(customer.address,240),date:"",time:"",tech:"",
  total:quote.value,discount:typeof quote.discount==="number"&&Number.isFinite(quote.discount)?quote.discount:undefined,
  catalogItems:items.map(item=>({id:item.productId||item.id,name:bounded(item.description,180),quantity:item.quantity,kind:item.kind})),
  createdAt:now.toISOString(),whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false};
 return {next:{...state,serviceOrders:[order,...state.serviceOrders],
  moduleRecords:{...state.moduleRecords,"Orçamentos":quotes(state).map(row=>row.id===budgetId?{...row,status:"Convertido em OS"}:row)}},budgetId,orderId,replay:false};
}

export function confirmedCrmAction(state:ActionState, prepared:Prepared,chat:ChatConversation){
 const customer=customerFor(state,chat);
 if(!customer)return false;
 const quote=linkedQuotes(state,chat,customer).find(row=>row.id===prepared.budgetId);
 if(prepared.draft)return Boolean(quote&&quote.crmBusinessKind===prepared.draft.businessKind
  &&JSON.stringify(quote.crmDraftContext)===JSON.stringify(prepared.draft.context));
 if(prepared.replyReview){
  const review=prepared.replyReview;
  return Boolean(quote&&(review.kind!=="acceptance"||customerApproved(quote))&&proposalReplyReviews(quote,review.version).some(saved=>saved.messageId===review.messageId
   &&saved.kind===review.kind&&saved.actor===review.actor&&saved.messageAt===review.messageAt&&saved.reviewedAt===review.reviewedAt));
 }
 if(prepared.loss)return Boolean(quote&&lostQuote(quote)&&quote.crmLossReason===prepared.loss.reason&&(quote.crmLossComment||"")===prepared.loss.comment);
 if(prepared.reopenedFrom)return Boolean(quote&&quote.crmReopenedFrom===prepared.reopenedFrom);
 return Boolean(quote&&(prepared.orderId?quote.status==="Convertido em OS"&&linkedOrder(state,quote,customer)?.id===prepared.orderId:true));
}
