import type {ChatConversation} from "./chatdesk-local.ts";
import type {ProspectPlan,ProspectLead} from "./chatdesk-prospect-plans.ts";
import {prospectFolderReply} from "./chatdesk-prospect-reply.ts";
export const folderDeliveryStates=["sem_registro","sem_canal","indisponivel","origem_conferir","processando","aceito","entregue","lido","falha","bloqueado","incerto"] as const;
export type FolderDelivery=typeof folderDeliveryStates[number];
export type FolderOutcome={leadId:string;name:string;city:string;delivery:FolderDelivery;response:"sem_vinculo"|"citada"|"interesse";folderAt?:string;replyAt?:string;optOut:boolean};
const rowBase=(lead:ProspectLead)=>({leadId:lead.id,name:lead.name,city:lead.city,response:"sem_vinculo" as const,optOut:lead.contact?.review==="nao_contatar"});
/** Latest tagged folder for this exact research record; never infer campaign
 * attribution from message text, a similar name, telephone alone or send time. */
export function prospectFolderOutcome(companyId:string,plan:ProspectPlan,lead:ProspectLead,chat:ChatConversation|null,unavailable=false,channel:"principal"|"2"|"3"|"4"="principal",accountNumber?:string):FolderOutcome{
 const base=rowBase(lead),phone=lead.contact?.phone;
 if(!phone||!/^55[1-9]\d{9,10}$/.test(phone))return {...base,delivery:"sem_canal"};
 if(unavailable)return {...base,delivery:"indisponivel"};
 if(!chat)return {...base,delivery:"sem_registro"};
 if(chat.companyId!==companyId||chat.phone!==phone||(chat.channelId??"principal")!==channel)return {...base,delivery:"origem_conferir"};
 const current={...base,optOut:base.optOut||chat.optOut||chat.marketingConsent?.status==="revoked"};
 const folder=chat.messages.filter(m=>m.direction==="out"&&m.prospectFolder?.planId===plan.id&&m.prospectFolder.leadId===lead.id).at(-1);
 if(!folder)return {...current,delivery:"sem_registro"};
 if(!folder.origin?.accountNumber||!folder.origin.instance||folder.origin.channel!==channel||accountNumber&&folder.origin.accountNumber!==accountNumber||!Number.isFinite(Date.parse(folder.at))||folder.hiddenLocally||folder.editedAt||folder.remoteAction?.action==="deleteEveryone"&&folder.remoteAction.status==="accepted")return {...current,delivery:"origem_conferir"};
 const info={...current,folderAt:folder.at};
 const accepted=folder.status==="accepted"&&Boolean(folder.providerMessageId);
 const delivery:FolderDelivery=folder.deliveryStatus==="failed"?"falha":folder.status?.startsWith("blocked")?"bloqueado":accepted&&folder.deliveryStatus==="read"?"lido":accepted&&folder.deliveryStatus==="delivered"?"entregue":accepted?"aceito":folder.status==="processing"||folder.status==="dispatching"?"processando":folder.status==="disconnected"?"falha":"incerto";
 const replies=accepted?chat.messages.filter(m=>m.direction==="in"&&m.replyToId===folder.providerMessageId).map(m=>prospectFolderReply(chat,companyId,folder.origin!.accountNumber!,m.id)).filter(r=>r?.folderId===folder.id):[];
 const latest=replies.at(-1);
 return {...info,delivery,response:latest?(latest.interest?"interesse":"citada"):"sem_vinculo",...(latest?{replyAt:latest.at}:{})};
}
export function prospectFolderOutcomeCounts(rows:readonly FolderOutcome[]){
 return {records:rows.length,accepted:rows.filter(r=>["aceito","entregue","lido"].includes(r.delivery)).length,delivered:rows.filter(r=>r.delivery==="entregue"||r.delivery==="lido").length,responses:rows.filter(r=>r.response!=="sem_vinculo").length,interest:rows.filter(r=>r.response==="interesse").length,pending:rows.filter(r=>["aceito","entregue","lido"].includes(r.delivery)&&r.response==="sem_vinculo"&&!r.optOut).length,attention:rows.filter(r=>["falha","bloqueado","incerto","indisponivel","origem_conferir","processando"].includes(r.delivery)).length};
}
