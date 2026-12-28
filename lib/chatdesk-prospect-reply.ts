import {isPolartech,isDedicatedProspectNumber} from "./proar-whatsapp-purpose.ts";
import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
import type {ProspectState} from "./chatdesk-prospect-plans.ts";
import {applyPipelineCommand,defaultPipeline,pipelineBlocked} from "./chatdesk-prospect-pipeline.ts";
export type ProspectReplyEvidence={companyId:string;phone:string;planId:string;leadId:string;planName:string;inboundId:string;folderId:string;at:string;interest:boolean};
const clean=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const visible=(m:ChatMessage)=>!m.hiddenLocally&&!m.editedAt&&!(m.remoteAction?.action==="deleteEveryone"&&m.remoteAction.status==="accepted");
/** Only a direct quote of the known, accepted folder identifies the campaign;
 * proximity or the same phone alone is not attribution. */
export function prospectFolderReply(chat:ChatConversation,companyId:string,accountNumber:string,eventId:string):ProspectReplyEvidence|null{
 const channel=chat.channelId??"principal";
 if(chat.companyId!==companyId||!accountNumber||(isPolartech(companyId)?!isDedicatedProspectNumber(companyId,accountNumber):channel!=="principal"))return null;
 const inbound=chat.messages.find(m=>m.direction==="in"&&m.id===eventId);
 if(!inbound||!inbound.replyToId||!visible(inbound)||inbound.origin?.channel!==channel||inbound.origin.accountNumber!==accountNumber||!inbound.origin.instance)return null;
 const candidates=chat.messages.filter(m=>m.direction==="out"&&m.prospectFolder&&m.providerMessageId===inbound.replyToId&&m.status==="accepted"&&m.deliveryStatus!=="failed"&&visible(m)&&m.origin?.channel===channel&&m.origin.accountNumber===accountNumber&&m.origin.instance===inbound.origin?.instance);
 if(candidates.length!==1)return null;
 const folder=candidates[0],ref=folder.prospectFolder!,start=Date.parse(folder.at),end=Date.parse(inbound.at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>30*86400000||!ref.planId||!ref.leadId||!ref.planName)return null;
 const text=clean(inbound.text||"");
 const refusal=/\b(?:nao|parar|sair|cancelar|sem interesse|dispenso)\b/.test(text);
 const interest=!chat.optOut&&chat.marketingConsent?.status!=="revoked"&&!inbound.mediaKind&&!refusal&&/\b(?:tenho interesse|temos interesse|gostaria de (?:um |uma )?(?:orcamento|proposta|informacoes)|qual (?:o |a )?(?:valor|preco)|quanto custa|pode (?:enviar|mandar) (?:o |a |um |uma )?(?:orcamento|proposta|informacoes)|quero (?:um |uma )?(?:orcamento|proposta|contratar))\b/.test(text);
 return {companyId,phone:chat.phone,planId:ref.planId,leadId:ref.leadId,planName:ref.planName,inboundId:inbound.id,folderId:folder.id,at:inbound.at,interest};
}
export function latestProspectFolderReply(chat:ChatConversation,companyId:string,accountNumber?:string){
 if(!accountNumber)return null;
 const replies=chat.messages.filter(m=>m.direction==="in"&&m.replyToId).slice(-20).reverse();
 return replies.map(m=>prospectFolderReply(chat,companyId,accountNumber,m.id)).find(Boolean)||null;
}
/** Advance only a qualified open record on an explicit interested response. No send,
 * no new lead, no regression of an advanced stage and no overwrite of manual tasks. */
export function applyProspectFolderReply(state:ProspectState,evidence:ProspectReplyEvidence,at:string){
 if(state.companyId!==evidence.companyId||!evidence.interest)return null;
 const plan=state.plans.find(p=>p.id===evidence.planId),lead=plan?.leads.find(l=>l.id===evidence.leadId);
 if(!plan||!lead||!plan.whatsapp||lead.status!=="qualificado"||lead.distance>plan.radius||lead.contact?.review!=="revisado"||lead.contact.phone!==evidence.phone||pipelineBlocked(state,lead))return null;
 const record=state.pipeline?.find(r=>r.planId===plan.id&&r.leadId===lead.id),fields=record||defaultPipeline(lead);
 if(fields.stage!=="novo"&&fields.stage!=="qualificado")return null;
 return applyPipelineCommand(state,{revision:state.revision,planId:plan.id,leadId:lead.id,fields:{stage:"contato_registrado",nextAction:fields.nextAction,dueDate:fields.dueDate,estimateCents:fields.estimateCents,note:fields.note}},"ProAR IA · Retorno ao folder",at);
}
