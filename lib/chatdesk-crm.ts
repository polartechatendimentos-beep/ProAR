import {acquisitionSource,crmAcquisitionSources} from "./crm-acquisition-source.ts";
import {crmConversationOrigin,crmSourceMessage,quoteOriginMatches,crmLeadPriority,crmFollowUp,crmStaffQuoteReview48h,crmLossEvidence,crmOrderStage} from "./proar-crm-evidence.ts";
import {quoteReviewAlreadyRecorded} from "./proar-crm-review-task.ts";
import {hasPendingBudgetOptions} from "./budget-option-comparison.ts";
import {budgetVersion,currentPublicBudget} from "./budget-link.ts";
import {createHash} from "node:crypto";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {actionPhone,uniqueAppointmentCustomer,type ActionRow as Row,type ActionState} from "./chatdesk-actions.ts";
import {isChatAttended} from "./chatdesk-next-action.ts";
import {detectChatIntents,type ChatActor,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";

export type CrmStage="contact"|"qualified"|"draft"|"sent"|"approved"|"converted"|"closed";
export type CrmCapabilities={draft:boolean;convert:boolean;source:boolean;originVerified?:boolean;financeEvidence?:boolean;fiscalEvidence?:boolean};
export type CrmItem={
 key:string;phone:string;customerId:string|null;customerName:string;service:string;stage:CrmStage;source?:string;acquisitionSource?:string;value?:number;
 history?:Array<{id:string;date:string;service:string;status:string;unit:string;equipment:string;pmocDue:string}>;followUpOverdue?:boolean;
 budgetId?:string;orderId?:string;orderStatus?:string;nextAction?:string;canDraft?:boolean;canConvert?:boolean;postSaleReviewAllowed?:boolean;originVerified?:boolean;accountLabel?:string;leadScore?:number;leadReasons?:string[];evidenceStage?:string;followUpHours?:number;staffQuoteReview?:{dueAt:string;review:"link-and-consent"};lossEvidence?:{kind:"staff"|"client";label:string};
};
export type CrmAction={action:"draft";phone:string;key?:string}|{action:"convert";phone:string;budgetId:string;key?:string}|{action:"source";phone:string;source:string};
export class CrmError extends Error {
 readonly status:number;
 constructor(message:string,status=409){super(message);this.status=status;}
}
const bounded=(value:unknown,max=120)=>typeof value==="string"?value.trim().slice(0,max):"";
const normal=(value:unknown)=>bounded(value,500).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const key=(parts:string[])=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const legacyContactKey=(chat:ChatConversation)=>key([chat.companyId,chat.phone]);
const legacyLeadKey=(chat:ChatConversation,sourceId:string)=>key([chat.companyId,chat.phone,sourceId]);
const numberScope=(chat:ChatConversation)=>{const origin=crmConversationOrigin(chat);return [chat.companyId,chat.channelId||"principal",origin?.accountNumber||"",origin?.instance||"",chat.phone];};
const contactKey=(chat:ChatConversation)=>chat.channelId?key(numberScope(chat)):legacyContactKey(chat);
const leadKey=(chat:ChatConversation,sourceId:string)=>chat.channelId?key([...numberScope(chat),sourceId]):legacyLeadKey(chat,sourceId);
const quotes=(state:ActionState)=>state.moduleRecords["Orçamentos"]||[];
const terminalQuote=(status:unknown)=>/^(convertid|cancelad|recusad|rejeitad|expirad|perdid)/.test(normal(status));
const customerApproved=(quote:Row)=>["aprovado","aceito pelo cliente","aprovado pelo cliente"].includes(normal(quote.status));
const released=(quote:Row)=>quote.approvalRequired!==true||normal(quote.approvalStatus)==="aprovado";
const activeQuote=(quote:Row,now:Date)=>typeof quote.endDate==="string"&&validAgendaDate(quote.endDate)&&quote.endDate>=agendaToday(now);
const commercialEligibility=(quote:Row,now:Date)=>!hasPendingBudgetOptions(quote)&&customerApproved(quote)&&released(quote)&&activeQuote(quote,now)&&(!quote.clientApproval||(quote.clientApproval as Row).decision==="Aprovado"&&(quote.clientApproval as Row).version===budgetVersion(quote));
const customerFor=(state:ActionState,chat:ChatConversation)=>{
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 return customer&&typeof customer.id==="string"&&bounded(customer.name)&&/^ativ[oa]$/.test(normal(customer.status))&&state.customers.filter(c=>c.id===customer.id).length===1?customer:undefined;
};
export const canWriteCrmChat=(actor:ChatActor,chat:ChatConversation)=>actor.admin||(actor.canWrite&&actor.writeSectors.includes(chat.sector)&&(!chat.assignee||chat.assignee===actor.username));
const recordId=(value:unknown)=>typeof value==="string"&&/^[#a-z0-9][a-z0-9-]{0,95}$/i.test(value)?value:"";
/** Internal attribution only, preserving history and customer-facing timestamps. */
export function prepareCrmContactSource(chat:ChatConversation,actor:ChatActor,source:string,expectedRevision:number,now=new Date()):ChatConversation|null{
 if(!crmAcquisitionSources.some(value=>value===source)||!canWriteCrmChat(actor,chat)||chat.revision!==expectedRevision||chat.source===source)return null;
 if(chat.messages.length>=1500)throw new CrmError("Histórico no limite. Preserve os registros e solicite revisão da gestão.",409);
 const at=now.toISOString(),id="crm-source-review-"+String(expectedRevision+1);
 if(chat.messages.some(message=>message.id===id))throw new CrmError("Referência da revisão já existente. Atualize a conversa.",409);
 const event:ChatMessage={id,direction:"event",text:"Origem comercial do contato: "+acquisitionSource(chat.source)+" → "+source,at,actor:actor.username};
 return {...chat,source,messages:[...chat.messages,event]};
}
export function parseCrmAction(body:unknown):CrmAction{
 if(!body||typeof body!=="object"||Array.isArray(body))throw new CrmError("Solicitação inválida.",400);
 const row=body as Row;
 if(row.channel!==undefined&&row.channel!=="principal")throw new CrmError("Este número está disponível apenas para consulta no CRM.",400);
 if(typeof row.phone!=="string"||row.phone.length>28||!/^[+0-9 ()-]+$/.test(row.phone))throw new CrmError("Informe um telefone brasileiro com DDD.",400);
 let phone:string;
 try{phone=actionPhone(row.phone);}catch{throw new CrmError("Informe um telefone brasileiro com DDD.",400);}
 if(row.key!==undefined&&(typeof row.key!=="string"||!/^[a-f0-9]{64}$/.test(row.key)))throw new CrmError("Referência da oportunidade inválida.",400);
 const sourceKey=row.key as string|undefined;
 if(row.action==="source"){
  const source=bounded(row.source,32);
  if(!crmAcquisitionSources.some(value=>value===source))throw new CrmError("Selecione uma origem válida.",400);
  return {action:"source",phone,source};
 }
 if(row.action==="draft")return {action:"draft",phone,key:sourceKey};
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
const sourceMessages=(chat:ChatConversation)=>{const origin=crmConversationOrigin(chat);return chat.messages.flatMap(message=>{
 const demand=crmSourceMessage(chat,message,origin)?knownService(message):null;
 return demand?[{...demand,message,id:leadKey(chat,message.id)}]:[];
}).sort((a,b)=>Date.parse(a.message.at)-Date.parse(b.message.at));};
const linkedQuotes=(state:ActionState,chat:ChatConversation,customer:Row)=>quotes(state)
 .filter(quote=>quote.customerId===customer.id&&typeof quote.crmSourceEventId==="string"&&recordId(quote.id)&&quotes(state).filter(q=>q.id===quote.id).length===1
  &&(chat.channelId?quoteOriginMatches(quote,chat):(!quote.crmOriginAccount||quoteOriginMatches(quote,chat)))
  &&((quote.crmContactKey===contactKey(chat)&&quote.crmLeadKey===leadKey(chat,quote.crmSourceEventId))
    ||(Boolean(chat.channelId)&&quoteOriginMatches(quote,chat)&&quote.crmContactKey===legacyContactKey(chat)&&quote.crmLeadKey===legacyLeadKey(chat,quote.crmSourceEventId))))
 .sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
function linkedOrder(state:ActionState,quote:Row,customer:Row){
 const matches=state.serviceOrders.filter(order=>order.sourceBudgetId===quote.id);
 if(matches.length===1&&matches[0].customerId===customer.id&&recordId(matches[0].id))return matches[0];
 return undefined;
}
const explicitChatOrder=(state:ActionState,chat:ChatConversation,customer?:Row)=>customer&&chat.orderId
 ?state.serviceOrders.find(order=>order.id===chat.orderId&&order.customerId===customer.id&&recordId(order.id)&&state.serviceOrders.filter(o=>o.id===order.id).length===1):undefined;
const rowBase=(state:ActionState,chat:ChatConversation,customer?:Row)=>({
 phone:chat.phone,customerId:customer?String(customer.id):null,customerName:bounded(customer?.name)||bounded(chat.name)||"Contato do WhatsApp",
 source:acquisitionSource(chat.source),
 history:customer?state.serviceOrders.filter(order=>order.customerId===customer.id&&recordId(order.id)&&state.serviceOrders.filter(o=>o.id===order.id).length===1).map(order=>{
  const pmoc=order.pmoc&&typeof order.pmoc==="object"?order.pmoc as Row:{};
  const executions=Array.isArray(order.pmocExecutions)?order.pmocExecutions as Row[]:[];
  const nextPmoc=[bounded(pmoc.reviewDate,20),...executions.map(item=>bounded(item.nextMaintenanceDate,20))].filter(validAgendaDate).sort()[0]||"";
  return {id:String(order.id),date:bounded(order.date||order.createdAt,40),service:bounded(order.service,180),status:bounded(order.status,80),unit:bounded(order.unit||order.sector||order.room,100),equipment:bounded(order.equipment||order.equipmentModel||order.model,100),pmocDue:nextPmoc};
 }).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,4):[]
});
// When the same customer requests the same service in two numbers, require
// internal review of an open CRM quote rather than silently creating a second.
function otherNumberDemand(state:ActionState,chat:ChatConversation,customer:Row,service:string){
 return quotes(state).some(q=>q.customerId===customer.id&&q.crmLeadKey&&normal(q.crmService)===normal(service)&&!terminalQuote(q.status)&&!quoteOriginMatches(q,chat)&&
 (q.crmOriginAccount||q.crmOriginChannel||q.crmContactKey===legacyContactKey(chat)));
}
function additionalWriteBlocked(chat:ChatConversation,customer:Row|undefined){
 return Boolean(chat.channelId&&(chat.optOut||customer?.whatsappOptOut===true));
}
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
function quoteStage(quote:Row,order:Row|undefined):CrmStage {
 if(order)return "converted";
 if(terminalQuote(quote.status))return "closed";
 if(customerApproved(quote))return "approved";
 return /^(enviado|em negociacao|aguardando retorno)$/.test(normal(quote.status))?"sent":"draft";
}

export function crmItemsForChat(state:ActionState,chat:ChatConversation,caps:CrmCapabilities,now=new Date()):CrmItem[]{
 const origin=caps.originVerified===false?null:crmConversationOrigin(chat);
 const customer=origin?customerFor(state,chat):undefined,base={...rowBase(state,chat,customer),originVerified:Boolean(origin),accountLabel:origin?"WhatsApp • "+origin.accountNumber!.slice(-4):"Origem a conferir",postSaleReviewAllowed:Boolean(origin&&customer&&caps.draft&&!chat.optOut&&chat.followUpTask?.status!=="Pendente")};
 const existing=customer?linkedQuotes(state,chat,customer):[];
 const newDemand=origin?availableDemand(chat,existing,state,customer):undefined;
 const rows:CrmItem[]=existing.slice(0,5).map(quote=>{
  const order=linkedOrder(state,quote,customer!);
  const stage=quoteStage(quote,order);
  const convertedElsewhere=state.serviceOrders.some(o=>o.sourceBudgetId===quote.id)||(state.moduleRecords.Vendas??[]).some(v=>v.sourceBudgetId===quote.id);
  const canConvert=caps.convert&&stage==="approved"&&!convertedElsewhere&&quoteOriginMatches(quote,chat)&&commercialEligibility(quote,now)&&!chat.optOut&&!additionalWriteBlocked(chat,customer);
  const candidate=stage==="sent"&&!convertedElsewhere&&customer?.whatsappOptOut!==true?crmFollowUp(chat,quote,now):null;
  const followUp=candidate&&!quoteReviewAlreadyRecorded(chat,String(quote.crmLeadKey),candidate.hours)?candidate:null;
  const followUpOverdue=Boolean(followUp);
  let staffQuoteReview:CrmItem["staffQuoteReview"];
  if(stage==="sent"&&!convertedElsewhere&&!isChatAttended(chat)&&customer?.whatsappOptOut!==true){
   try{currentPublicBudget(quotes(state),state.customers,String(quote.id),agendaToday(now));staffQuoteReview=crmStaffQuoteReview48h(chat,quote,now)??undefined;}catch{/* incomplete or expired quote is not a return candidate */}
  }

  const nextAction=stage==="draft"?"Completar itens e valores no orçamento.":stage==="sent"?(staffQuoteReview?"Revisão interna após 48h: confira aceite no link, versão e consentimento antes de falar com o cliente.":followUpOverdue?"Retorno elegível pela cadência de "+followUp?.hours+"h. Confira antes de preparar tarefa.":"Acompanhar o retorno do orçamento."):
   stage==="approved"?(canConvert?"Abrir OS sem reservar horário.":"Confira validade, alçada e permissões."):order?"Acompanhar a OS no ProAR.":undefined;
  const loss=crmLossEvidence(quote);
  return {...base,...(order?{evidenceStage:crmOrderStage(state,order,chat,{finance:caps.financeEvidence,fiscal:caps.fiscalEvidence},now)}:{}),...(loss?{lossEvidence:loss}:{}),...(followUp?{followUpHours:followUp.hours}:{}),...(staffQuoteReview?{staffQuoteReview}:{}),key:String(quote.crmLeadKey),acquisitionSource:acquisitionSource(quote.crmAcquisitionSource),service:bounded(quote.crmService),stage,value:typeof quote.value==="number"&&Number.isFinite(quote.value)?quote.value:undefined,budgetId:String(quote.id),orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,nextAction,followUpOverdue,canConvert};
 });
 if(newDemand&&(!rows.length||!chat.optOut)){
  const priority=crmLeadPriority(chat,customer,newDemand.message);
  const crossNumber=Boolean(customer&&otherNumberDemand(state,chat,customer,newDemand.service));
  const blocked=additionalWriteBlocked(chat,customer)||Boolean(chat.channelId&&(isChatAttended(chat)||chat.stage==="Concluído"));
  rows.push({...base,...(priority?{leadScore:priority.score,leadReasons:priority.reasons}:{}),key:newDemand.id,service:newDemand.service,stage:"qualified",canDraft:Boolean(customer&&caps.draft&&!chat.optOut&&!blocked&&!crossNumber),
   nextAction:crossNumber?"Há um orçamento CRM aberto deste serviço em outro número ou sem origem confirmada. Confira antes de criar outro.":blocked?"Atendimento encerrado ou contato bloqueado. Confira antes de criar rascunho.":!customer?"Confira se o telefone pertence a um único cliente ativo no ProAR.":chat.optOut?"Contato solicitou interrupção.":"Criar rascunho interno, sem preço nem envio."});
 }
 if(!rows.length){
  const order=explicitChatOrder(state,chat,customer);
  rows.push({...base,key:contactKey(chat),service:bounded(order?.service)||(origin?bounded(chat.intake?.service):""),stage:order?"converted":chat.stage==="Concluído"?"closed":"contact",
   orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,...(order?{evidenceStage:crmOrderStage(state,order,chat,{finance:caps.financeEvidence,fiscal:caps.fiscalEvidence},now)}:{}),nextAction:!origin?"Origem física não comprovada. Confira a conversa antes de vincular ou responder.":order?"Acompanhar a OS vinculada.":"Aguardando uma solicitação de serviço identificável."});
 }
 return rows;
}

type Prepared={next:ActionState;budgetId:string;orderId?:string;replay:boolean};
export function prepareCrmAction(state:ActionState,chat:ChatConversation,action:CrmAction,now=new Date()):Prepared{
 if(action.action==="source")throw new CrmError("A origem é salva no atendimento, sem alterar o ERP.");
 if(action.phone!==chat.phone)throw new CrmError("Conversa não encontrada.",404);
 if(chat.channelId&&!action.key)throw new CrmError("Selecione a oportunidade exata deste número.",400);
 const origin=crmConversationOrigin(chat);if(!origin)throw new CrmError("Origem física da conversa não comprovada.");
 const customer=customerFor(state,chat);
 if(!customer)throw new CrmError("Vincule o WhatsApp a um único cadastro ativo no ProAR antes de continuar.");
 const previous=linkedQuotes(state,chat,customer);
 if(action.action==="draft"){
  const replay=action.key?previous.find(quote=>quote.crmLeadKey===action.key):previous[0];
  if(replay){if(!quoteOriginMatches(replay,chat))throw new CrmError("Origem do orçamento anterior não comprovada. Confira no ERP.");return {next:state,budgetId:String(replay.id),replay:true};}
  if(chat.optOut||additionalWriteBlocked(chat,customer))throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
  if(chat.channelId&&(isChatAttended(chat)||chat.stage==="Concluído"))throw new CrmError("Reabra o atendimento antes de criar outro orçamento.");
  const source=availableDemand(chat,previous,state,customer);
  if(!source||action.key&&source.id!==action.key)throw new CrmError("A conversa mudou ou não há uma nova solicitação de serviço identificável. Atualize a fila.");
  if(otherNumberDemand(state,chat,customer,source.service))throw new CrmError("Há um orçamento CRM aberto deste serviço em outro número ou sem origem confirmada. Confira no ERP.");
  // A second request on this contact requires the distinct opportunity selected by the operator.
  if(previous.length&&!action.key)throw new CrmError("Selecione a nova oportunidade antes de criar outro rascunho.");
  const budgetId="ORC-CRM-"+source.id.slice(0,24).toUpperCase();
  if(quotes(state).some(quote=>quote.id===budgetId))throw new CrmError("Já existe uma referência para esta oportunidade. Confira a base.");
  const date=agendaToday(now);
  const budget={id:budgetId,name:"Orçamento • "+bounded(customer.name),client:bounded(customer.name),customerId:customer.id,
   status:"Em elaboração",category:"Produtos e serviços",description:"Rascunho interno do Atendimento. Revise o serviço, os itens e os valores no módulo Orçamentos.",
   reference:"Atendimento • "+source.service,purchaseItems:[],date,createdAt:now.toISOString(),
   crmAcquisitionSource:acquisitionSource(chat.source),crmContactKey:contactKey(chat),crmLeadKey:source.id,crmSourceEventId:source.message.id,crmService:source.service,crmOriginChannel:origin.channel,crmOriginAccount:origin.accountNumber,crmOriginInstance:origin.instance};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":[budget,...quotes(state)]}},budgetId,replay:false};
 }
 const quote=previous.find(row=>row.id===action.budgetId&&(!action.key||row.crmLeadKey===action.key));
 if(!quote||!quoteOriginMatches(quote,chat))throw new CrmError("Orçamento não vinculado a esta conversa.",404);
 const budgetId=String(quote.id);
 const prior=linkedOrder(state,quote,customer);
 if(prior)return {next:state,budgetId,orderId:String(prior.id),replay:true};
 if(state.serviceOrders.some(order=>order.sourceBudgetId===budgetId)||(state.moduleRecords.Vendas||[]).some(sale=>sale.sourceBudgetId===budgetId)||terminalQuote(quote.status))throw new CrmError("O orçamento já foi convertido ou encerrado. Confira o registro no ERP.");
 if(chat.optOut||additionalWriteBlocked(chat,customer))throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
 if(!commercialEligibility(quote,now))throw new CrmError("É necessário o aceite explícito do cliente, orçamento vigente e alçada aprovada quando aplicável.");
 if(typeof quote.value!=="number"||!Number.isFinite(quote.value)||quote.value<0||!Array.isArray(quote.purchaseItems))throw new CrmError("Revise os itens e o valor aprovado antes de abrir a OS.");
 const items=quote.purchaseItems.filter(row=>row&&typeof row==="object"&&row.kind!=="Custo adicional");
 if(!items.length||items.length>150||!items.some(item=>item.kind==="Serviço")||items.some(item=>!["Serviço","Produto"].includes(item.kind)
  ||!bounded(item.description,180)||!bounded(item.productId||item.id,120)||!Number.isFinite(item.quantity)||item.quantity<=0))throw new CrmError("Revise os itens aprovados. O orçamento deve conter um serviço válido.");
 const structureIds=[quote.structureId,quote.unitId,quote.sectorId,quote.roomId].filter(Boolean);
 const structures=state.moduleRecords["Unidades e setores"]||[];
 if(structureIds.some(id=>!structures.some(row=>row.id===id&&(row.customerId===customer.id))))throw new CrmError("Confira a unidade do orçamento antes de abrir a OS.");
 const location=structures.find(row=>row.id===(quote.roomId||quote.sectorId||quote.structureId||quote.unitId));
 const sequence=state.serviceOrders.reduce((max,row)=>{
  const match=String(row.id).match(/^#?OS-(\d+)$/i),number=match?Number(match[1]):0;
  return Number.isSafeInteger(number)?Math.max(max,number):max;
 },15499)+1;
 if(!Number.isSafeInteger(sequence))throw new CrmError("Confira a sequência de OS da empresa.");
 const orderId=`#OS-${String(sequence).padStart(5,"0")}`;
 const order={id:orderId,sourceBudgetId:budgetId,...(quote.crmAcquisitionSource!==undefined?{crmAcquisitionSource:acquisitionSource(quote.crmAcquisitionSource)}:{}),customerId:customer.id,client:bounded(customer.name),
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
 const expected=quotes(prepared.next).find(row=>row.id===prepared.budgetId);
 if(!quote||!expected||quote.crmAcquisitionSource!==expected.crmAcquisitionSource||!quoteOriginMatches(quote,chat))return false;
 const order=linkedOrder(state,quote,customer);
 return Boolean(prepared.orderId?quote.status==="Convertido em OS"&&order?.id===prepared.orderId&&order.crmAcquisitionSource===quote.crmAcquisitionSource:true);
}
