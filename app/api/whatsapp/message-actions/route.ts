import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat,changeChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {originMatchesChat,verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {evolutionRequestWithConfig} from "@/lib/proar-evolution";
import {isWhatsAppContactBlocked} from "@/lib/whatsapp-channel-optout";
import {actionableMessage,localMessageAction,validateRemoteAction,verifiedProviderKey,providerMutationAccepted,reactionChoices,type MessageAction} from "@/lib/whatsapp-message-actions";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
// The upstream delete/update implementation has versions which query message
// keys without instance scope. Never activate on an unverified provider.
const remoteMutationsSafe=()=>process.env.PROAR_WHATSAPP_REMOTE_MUTATIONS_HOMOLOGATED==="true";
export async function GET(request:NextRequest){
 if(!chatAccess(request))return reply({error:"Não autorizado."},403);
 return reply({deleteEveryone:remoteMutationsSafe(),edit:remoteMutationsSafe()});
}
export async function POST(request:NextRequest){
 const access=chatAccess(request);
 if(!access||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Não autorizado."},403);
 try{
  const raw=await request.text();if(raw.length>5000)return reply({error:"Operação inválida."},413);
  const data=JSON.parse(raw),phone=String(data.phone||""),rawChannel=data.channel,id=String(data.id||""),direction=String(data.direction||""),requestId=String(data.requestId||""),action=data.action as MessageAction;
  if(!/^[1-9]\d{9,14}$/.test(phone)||!rawChannel||!id||id.length>512||!["in","out"].includes(direction)||!/^[a-f0-9-]{36}$/i.test(requestId)||!["hide","restore","star","unstar","react","deleteEveryone","edit"].includes(action))return reply({error:"Operação inválida."},400);
  const channel=rawChannel==="principal"?undefined:additionalChannel(rawChannel);
  await assertActiveWhatsAppCompany(access.companyId);
  const before=await readChat(access.companyId,phone,channel);
  const allowed=(chat:typeof before)=>!!chat&&canReadChat(access.actor,chat)&&(access.actor.admin||access.actor.writeSectors.includes(chat.sector)&&(!chat.assignee||chat.assignee===access.actor.username));
  if(!before||!allowed(before))return reply({error:"Sem permissão para esta conversa."},403);
  if(before.requests.includes(requestId))return reply({message:"Operação já registrada. Confira a conversa."});
  const message=actionableMessage(before,id,direction);
  if(!message)return reply({error:"Mensagem indisponível."},404);
  if((action==="hide"||action==="deleteEveryone"||action==="edit")&&data.confirmed!==true)return reply({error:"Confirme a operação antes de continuar."},400);
  if(["hide","restore","star","unstar"].includes(action)){
   await changeChat(access.companyId,phone,chat=>{if(!chat||!allowed(chat))throw Error("Permissões alteradas.");return localMessageAction(chat,access.actor,id,direction,action,requestId,new Date().toISOString());},channel);
   return reply({message:action==="hide"?"Mensagem ocultada no ProAR; o WhatsApp não foi alterado.":action==="restore"?"Mensagem restaurada.":action==="star"?"Mensagem favoritada.":"Mensagem removida dos favoritos."});
  }
  if(action==="react"&&(!reactionChoices.includes(data.reaction)||before.optOut||await isWhatsAppContactBlocked(access.companyId,phone)))return reply({error:"Reação inválida ou contato bloqueado."},409);
  if(action==="edit"&&(typeof data.text!=="string"||!data.text.trim()||data.text.length>3000))return reply({error:"Informe o novo texto."},400);
  if((action==="edit"||action==="deleteEveryone")&&!remoteMutationsSafe())return reply({error:"Apagar para todos e editar exigem homologação da versão do provedor. Por enquanto use Ocultar no ProAR."},409);
  const config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return reply({error:"WhatsApp desconectado."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!origin.accountNumber||!originMatchesChat(before,origin))return reply({error:"Número de origem não confirmado."},409);
  validateRemoteAction(message,action,origin.accountNumber,origin.instance,origin.channel,Date.now(),remoteMutationsSafe());
  const target=await verifiedProviderKey(config,phone,message);
  const reserved=await changeChat(access.companyId,phone,chat=>{
   if(!chat||!allowed(chat)||!originMatchesChat(chat,origin))throw Error("Atendimento alterado.");
   if(chat.requests.includes(requestId))return null;
   const next=structuredClone(chat),current=actionableMessage(next,id,direction);
   if(!current)throw Error("Mensagem indisponível.");
   validateRemoteAction(current,action,origin.accountNumber!,origin.instance,origin.channel,Date.now(),remoteMutationsSafe());
   current.remoteAction={id:requestId,action:action as "react"|"deleteEveryone"|"edit",status:"pending",at:new Date().toISOString(),by:access.actor.username};
   next.requests=[...next.requests,requestId].slice(-1500);
   return next;
  },channel);
  if(!reserved.changed)return reply({message:"Operação já registrada."});
  let accepted=false;
  try{
   const live=await verifiedWhatsAppOrigin(config,channel??"principal"),current=await readChat(access.companyId,phone,channel);
   if(!current||!allowed(current)||live.accountNumber!==origin.accountNumber||!originMatchesChat(current,live)||action==="react"&&(current.optOut||await isWhatsAppContactBlocked(access.companyId,phone)))throw Error("Contexto alterado.");
   const status=await evolutionRequestWithConfig(config,"instance/connectionState");if(status?.instance?.state!=="open")throw Error("Desconectado.");
   let result:unknown;
   if(action==="react")result=await evolutionRequestWithConfig(config,"message/sendReaction",{key:target,reaction:data.reaction});
   else if(action==="edit"&&remoteMutationsSafe())result=await evolutionRequestWithConfig(config,"chat/updateMessage",{number:phone,key:target,text:data.text.trim()});
   else if(action==="deleteEveryone"&&remoteMutationsSafe()){
    const url=new URL("chat/deleteMessageForEveryone/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/");
    const res=await fetch(url,{method:"DELETE",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify(target),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error("Provedor não confirmou.");result=await res.json();
   }
   accepted=providerMutationAccepted(action,target,result);
  }catch{/* Unknown outcome: do not retry automatically or report deletion. */}
  await changeChat(access.companyId,phone,chat=>{
   if(!chat)return null;const next=structuredClone(chat),current=actionableMessage(next,id,direction);
   if(!current||current.remoteAction?.id!==requestId)return null;
   current.remoteAction.status=accepted?"accepted":"unknown";
   if(accepted&&action==="react")current.ownReaction=data.reaction||undefined;
   if(accepted&&action==="edit"){current.editHistory=[...(current.editHistory||[]),{text:current.text,at:new Date().toISOString(),by:access.actor.username}].slice(-20);current.text=data.text.trim();current.editedAt=new Date().toISOString();}
   return next;
  },channel);
  return reply({message:accepted?"Operação aceita pelo WhatsApp; entrega ainda depende do provedor.":"Operação sem confirmação. Confira o WhatsApp antes de repetir."},accepted?200:502);
 }catch(e){return reply({error:e instanceof Error?e.message:"Não foi possível executar a operação."},409);}
}
