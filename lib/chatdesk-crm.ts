import {crmConversationOrigin,crmSourceMessage,quoteOriginMatches,crmLeadPriority,crmFollowUp,crmLossEvidence,crmOrderStage} from "./proar-crm-evidence.ts";
import {quoteReviewAlreadyRecorded} from "./proar-crm-review-task.ts";
import {budgetVersion} from "./budget-link.ts";
import {createHash} from "node:crypto";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {actionPhone,uniqueAppointmentCustomer,type ActionRow as Row,type ActionState} from "./chatdesk-actions.ts";
import {detectChatIntents,type ChatActor,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";

export type CrmStage="contact"|"qualified"|"draft"|"sent"|"approved"|"converted"|"closed";
export type CrmCapabilities={draft:boolean;convert:boolean;source:boolean;originVerified?:boolean;financeEvidence?:boolean;fiscalEvidence?:boolean};
export type CrmItem={
 key:string;phone:string;customerId:string|null;customerName:string;service:string;stage:CrmStage;source?:string;value?:number;
 history?:Array<{id:string;date:string;service:string;status:string;unit:string;equipment:string;pmocDue:string}>;followUpOverdue?:boolean;
 budgetId?:string;orderId?:string;orderStatus?:string;nextAction?:string;canDraft?:boolean;canConvert?:boolean;postSaleReviewAllowed?:boolean;originVerified?:boolean;accountLabel?:string;leadScore?:number;leadReasons?:string[];evidenceStage?:string;followUpHours?:number;lossEvidence?:{kind:"staff"|"client";label:string};
};
export type CrmAction={action:"draft";phone:string;key?:string}|{action:"convert";phone:string;budgetId:string;key?:string}|{action:"source";phone:string;source:string};
export class CrmError extends Error {
 readonly status:number;
 constructor(message:string,status=409){super(message);this.status=status;}
}
const bounded=(value:unknown,max=120)=>typeof value==="string"?value.trim().slice(0,max):"";
const normal=(value:unknown)=>bounded(value,500).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const key=(parts:string[])=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const contactKey=(chat:ChatConversation)=>key([chat.companyId,chat.phone]);
const leadKey=(chat:ChatConversation,sourceId:string)=>key([chat.companyId,chat.phone,sourceId]);
const quotes=(state:ActionState)=>state.moduleRecords["Orçamentos"]||[];
const terminalQuote=(status:unknown)=>/^(convertid|cancelad|recusad|rejeitad|expirad|perdid)/.test(normal(status));
const customerApproved=(quote:Row)=>["aprovado","aceito pelo cliente","aprovado pelo cliente"].includes(normal(quote.status));
const released=(quote:Row)=>quote.approvalRequired!==true||normal(quote.approvalStatus)==="aprovado";
const activeQuote=(quote:Row,now:Date)=>typeof quote.endDate==="string"&&validAgendaDate(quote.endDate)&&quote.endDate>=agendaToday(now);
const commercialEligibility=(quote:Row,now:Date)=>customerApproved(quote)&&released(quote)&&activeQuote(quote,now)&&(!quote.clientApproval||(quote.clientApproval as Row).decision==="Aprovado"&&(quote.clientApproval as Row).version===budgetVersion(quote));
type CrmReadIndex={
 customerPhones:Map<string,Row[]>;customerIds:Map<unknown,number>;
 quotesByContact:Map<unknown,Row[]>;quoteIds:Map<unknown,number>;
 ordersByCustomer:Map<unknown,Row[]>;ordersByBudget:Map<unknown,Row[]>;ordersById:Map<unknown,Row[]>;
 soldBudgets:Set<unknown>;
};
const groupRow=<K>(map:Map<K,Row[]>,key:K,row:Row)=>{const group=map.get(key);if(group)group.push(row);else map.set(key,[row]);};
const increment=(map:Map<unknown,number>,key:unknown)=>map.set(key,(map.get(key)||0)+1);
const normalizedPhone=(value:unknown)=>{try{return actionPhone(value);}catch{return "";}};
function createCrmReadIndex(state:ActionState):CrmReadIndex{
 const index:CrmReadIndex={customerPhones:new Map(),customerIds:new Map(),quotesByContact:new Map(),quoteIds:new Map(),ordersByCustomer:new Map(),ordersByBudget:new Map(),ordersById:new Map(),soldBudgets:new Set()};
 for(const customer of state.customers){
  increment(index.customerIds,customer.id);
  for(const phone of new Set([normalizedPhone(customer.whatsapp),normalizedPhone(customer.phone)]))if(phone)groupRow(index.customerPhones,phone,customer);
 }
 for(const quote of quotes(state)){increment(index.quoteIds,quote.id);groupRow(index.quotesByContact,quote.crmContactKey,quote);}
 for(const order of state.serviceOrders){groupRow(index.ordersByCustomer,order.customerId,order);groupRow(index.ordersByBudget,order.sourceBudgetId,order);groupRow(index.ordersById,order.id,order);}
 for(const sale of state.moduleRecords.Vendas??[])index.soldBudgets.add(sale.sourceBudgetId);
 return index;
}
const customerFor=(state:ActionState,chat:ChatConversation,index?:CrmReadIndex)=>{
 const matches=index?.customerPhones.get(normalizedPhone(chat.phone));
 const customer=index?(matches?.length===1&&matches[0].id?matches[0]:undefined):uniqueAppointmentCustomer(state.customers,chat.phone);
 return customer&&typeof customer.id==="string"&&bounded(customer.name)&&/^ativ[oa]$/.test(normal(customer.status))&&(index?index.customerIds.get(customer.id):state.customers.filter(c=>c.id===customer.id).length)===1?customer:undefined;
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
  if(!["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"].includes(source))throw new CrmError("Selecione uma origem válida.",400);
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
const linkedQuotes=(state:ActionState,chat:ChatConversation,customer:Row,index?:CrmReadIndex)=>{const contact=contactKey(chat);return (index?index.quotesByContact.get(contact)||[]:quotes(state))
 .filter(quote=>quote.crmContactKey===contact&&quote.customerId===customer.id&&typeof quote.crmSourceEventId==="string"
  &&quote.crmLeadKey===leadKey(chat,quote.crmSourceEventId)&&recordId(quote.id)&&(index?index.quoteIds.get(quote.id):quotes(state).filter(q=>q.id===quote.id).length)===1&&(!quote.crmOriginAccount||quoteOriginMatches(quote,chat)))
 .sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));};
function linkedOrder(state:ActionState,quote:Row,customer:Row,index?:CrmReadIndex){
 const matches=index?index.ordersByBudget.get(quote.id)||[]:state.serviceOrders.filter(order=>order.sourceBudgetId===quote.id);
 if(matches.length===1&&matches[0].customerId===customer.id&&recordId(matches[0].id))return matches[0];
 return undefined;
}
const explicitChatOrder=(state:ActionState,chat:ChatConversation,customer?:Row,index?:CrmReadIndex)=>customer&&chat.orderId
 ?(index?index.ordersById.get(chat.orderId)||[]:state.serviceOrders).find(order=>order.id===chat.orderId&&order.customerId===customer.id&&recordId(order.id)&&(index?index.ordersById.get(order.id)?.length:state.serviceOrders.filter(o=>o.id===order.id).length)===1):undefined;
const rowBase=(state:ActionState,chat:ChatConversation,customer?:Row,index?:CrmReadIndex)=>({
 phone:chat.phone,customerId:customer?String(customer.id):null,customerName:bounded(customer?.name)||bounded(chat.name)||"Contato do WhatsApp",
 source:["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"].includes(String(chat.source))?String(chat.source):"WhatsApp",
 history:customer?(index?index.ordersByCustomer.get(customer.id)||[]:state.serviceOrders).filter(order=>order.customerId===customer.id&&recordId(order.id)&&(index?index.ordersById.get(order.id)?.length:state.serviceOrders.filter(o=>o.id===order.id).length)===1).map(order=>{
  const pmoc=order.pmoc&&typeof order.pmoc==="object"?order.pmoc as Row:{};
  const executions=Array.isArray(order.pmocExecutions)?order.pmocExecutions as Row[]:[];
  const nextPmoc=[bounded(pmoc.reviewDate,20),...executions.map(item=>bounded(item.nextMaintenanceDate,20))].filter(validAgendaDate).sort()[0]||"";
  return {id:String(order.id),date:bounded(order.date||order.createdAt,40),service:bounded(order.service,180),status:bounded(order.status,80),unit:bounded(order.unit||order.sector||order.room,100),equipment:bounded(order.equipment||order.equipmentModel||order.model,100),pmocDue:nextPmoc};
 }).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,4):[]
});
function availableDemand(chat:ChatConversation,existing:Row[],state:ActionState,customer?:Row,index?:CrmReadIndex){
 const sources=sourceMessages(chat);
 if(!existing.length)return sources[0];
 const latest=existing[0];
 if(!(terminalQuote(latest.status)||(customer&&linkedOrder(state,latest,customer,index))))return undefined;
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

export function crmItemsForChat(state:ActionState,chat:ChatConversation,caps:CrmCapabilities,now=new Date(),index?:CrmReadIndex):CrmItem[]{
 const origin=caps.originVerified===false?null:crmConversationOrigin(chat);
 const customer=origin?customerFor(state,chat,index):undefined,base={...rowBase(state,chat,customer,index),originVerified:Boolean(origin),accountLabel:origin?"WhatsApp • "+origin.accountNumber!.slice(-4):"Origem a conferir",postSaleReviewAllowed:Boolean(origin&&customer&&caps.draft&&!chat.optOut&&chat.followUpTask?.status!=="Pendente")};
 const existing=customer?linkedQuotes(state,chat,customer,index):[];
 const newDemand=origin?availableDemand(chat,existing,state,customer,index):undefined;
 const rows:CrmItem[]=existing.slice(0,5).map(quote=>{
  const order=linkedOrder(state,quote,customer!,index);
  const stage=quoteStage(quote,order),canConvert=caps.convert&&stage==="approved"&&quoteOriginMatches(quote,chat)&&commercialEligibility(quote,now)&&!chat.optOut;
  const convertedElsewhere=index?(index.ordersByBudget.has(quote.id)||index.soldBudgets.has(quote.id)):(state.serviceOrders.some(o=>o.sourceBudgetId===quote.id)||(state.moduleRecords.Vendas??[]).some(v=>v.sourceBudgetId===quote.id));
  const candidate=stage==="sent"&&!convertedElsewhere&&customer?.whatsappOptOut!==true?crmFollowUp(chat,quote,now):null;
  const followUp=candidate&&!quoteReviewAlreadyRecorded(chat,String(quote.crmLeadKey),candidate.hours)?candidate:null;
  const followUpOverdue=Boolean(followUp);
  const nextAction=stage==="draft"?"Completar itens e valores no orçamento.":stage==="sent"?(followUpOverdue?"Retorno elegível pela cadência de "+followUp?.hours+"h. Confira antes de preparar tarefa.":"Acompanhar o retorno do orçamento."):
   stage==="approved"?(canConvert?"Abrir OS sem reservar horário.":"Confira validade, alçada e permissões."):order?"Acompanhar a OS no ProAR.":undefined;
  const loss=crmLossEvidence(quote);
  return {...base,...(order?{evidenceStage:crmOrderStage(state,order,chat,{finance:caps.financeEvidence,fiscal:caps.fiscalEvidence},now)}:{}),...(loss?{lossEvidence:loss}:{}),...(followUp?{followUpHours:followUp.hours}:{}),key:String(quote.crmLeadKey),service:bounded(quote.crmService),stage,value:typeof quote.value==="number"&&Number.isFinite(quote.value)?quote.value:undefined,budgetId:String(quote.id),orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,nextAction,followUpOverdue,canConvert};
 });
 if(newDemand&&(!rows.length||!chat.optOut)){
  const priority=crmLeadPriority(chat,customer,newDemand.message);
  rows.push({...base,...(priority?{leadScore:priority.score,leadReasons:priority.reasons}:{}),key:newDemand.id,service:newDemand.service,stage:"qualified",canDraft:Boolean(customer&&caps.draft&&!chat.optOut),
   nextAction:!customer?"Confira se o telefone pertence a um único cliente ativo no ProAR.":chat.optOut?"Contato solicitou interrupção.":"Criar rascunho interno, sem preço nem envio."});
 }
 if(!rows.length){
  const order=explicitChatOrder(state,chat,customer,index);
  rows.push({...base,key:contactKey(chat),service:bounded(order?.service)||(origin?bounded(chat.intake?.service):""),stage:order?"converted":chat.stage==="Concluído"?"closed":"contact",
   orderId:order?String(order.id):undefined,orderStatus:bounded(order?.status)||undefined,...(order?{evidenceStage:crmOrderStage(state,order,chat,{finance:caps.financeEvidence,fiscal:caps.fiscalEvidence},now)}:{}),nextAction:!origin?"Origem física não comprovada. Confira a conversa antes de vincular ou responder.":order?"Acompanhar a OS vinculada.":"Aguardando uma solicitação de serviço identificável."});
 }
 return rows;
}

/** One immutable ERP snapshot per authorized GET; never shared across requests or used for mutations. */
export function createCrmProjection(state:ActionState,now=new Date()){
 const index=createCrmReadIndex(state);
 return (chat:ChatConversation,caps:CrmCapabilities)=>crmItemsForChat(state,chat,caps,now,index);
}

type Prepared={next:ActionState;budgetId:string;orderId?:string;replay:boolean};
export function prepareCrmAction(state:ActionState,chat:ChatConversation,action:CrmAction,now=new Date()):Prepared{
 if(action.action==="source")throw new CrmError("A origem é salva no atendimento, sem alterar o ERP.");
 if(action.phone!==chat.phone)throw new CrmError("Conversa não encontrada.",404);
 const origin=crmConversationOrigin(chat);if(!origin)throw new CrmError("Origem física da conversa não comprovada.");
 const customer=customerFor(state,chat);
 if(!customer)throw new CrmError("Vincule o WhatsApp a um único cadastro ativo no ProAR antes de continuar.");
 const previous=linkedQuotes(state,chat,customer);
 if(action.action==="draft"){
  const replay=action.key?previous.find(quote=>quote.crmLeadKey===action.key):previous[0];
  if(replay){if(!quoteOriginMatches(replay,chat))throw new CrmError("Origem do orçamento anterior não comprovada. Confira no ERP.");return {next:state,budgetId:String(replay.id),replay:true};}
  if(chat.optOut)throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
  const source=availableDemand(chat,previous,state,customer);
  if(!source||action.key&&source.id!==action.key)throw new CrmError("A conversa mudou ou não há uma nova solicitação de serviço identificável. Atualize a fila.");
  // A second request on this contact requires the distinct opportunity selected by the operator.
  if(previous.length&&!action.key)throw new CrmError("Selecione a nova oportunidade antes de criar outro rascunho.");
  const budgetId="ORC-CRM-"+source.id.slice(0,24).toUpperCase();
  if(quotes(state).some(quote=>quote.id===budgetId))throw new CrmError("Já existe uma referência para esta oportunidade. Confira a base.");
  const date=agendaToday(now);
  const budget={id:budgetId,name:"Orçamento • "+bounded(customer.name),client:bounded(customer.name),customerId:customer.id,
   status:"Em elaboração",category:"Produtos e serviços",description:"Rascunho interno do Atendimento. Revise o serviço, os itens e os valores no módulo Orçamentos.",
   reference:"Atendimento • "+source.service,purchaseItems:[],date,createdAt:now.toISOString(),
   crmContactKey:contactKey(chat),crmLeadKey:source.id,crmSourceEventId:source.message.id,crmService:source.service,crmOriginChannel:origin.channel,crmOriginAccount:origin.accountNumber,crmOriginInstance:origin.instance};
  return {next:{...state,moduleRecords:{...state.moduleRecords,"Orçamentos":[budget,...quotes(state)]}},budgetId,replay:false};
 }
 const quote=previous.find(row=>row.id===action.budgetId&&(!action.key||row.crmLeadKey===action.key));
 if(!quote||!quoteOriginMatches(quote,chat))throw new CrmError("Orçamento não vinculado a esta conversa.",404);
 const budgetId=String(quote.id);
 const prior=linkedOrder(state,quote,customer);
 if(prior)return {next:state,budgetId,orderId:String(prior.id),replay:true};
 if(state.serviceOrders.some(order=>order.sourceBudgetId===budgetId)||(state.moduleRecords.Vendas||[]).some(sale=>sale.sourceBudgetId===budgetId)||terminalQuote(quote.status))throw new CrmError("O orçamento já foi convertido ou encerrado. Confira o registro no ERP.");
 if(chat.optOut)throw new CrmError("O contato solicitou interrupção. Revise o atendimento.");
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
 const order={id:orderId,sourceBudgetId:budgetId,customerId:customer.id,client:bounded(customer.name),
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
 return Boolean(quote&&quoteOriginMatches(quote,chat)&&(prepared.orderId?quote.status==="Convertido em OS"&&linkedOrder(state,quote,customer)?.id===prepared.orderId:true));
}
