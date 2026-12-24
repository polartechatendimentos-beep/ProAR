import type {ChatMessage,ChatConversation,ChatActor} from "./chatdesk-local.ts";
import type {EvolutionConfig} from "./proar-evolution.ts";
import {parseEvolutionInbound,parseEvolutionOutbound} from "./chatdesk-events.ts";
export const reactionChoices=["👍","❤️","😂","😮","😢","🙏",""] as const;
export type MessageAction="hide"|"restore"|"star"|"unstar"|"react"|"deleteEveryone"|"edit";
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
export function actionableMessage(chat:ChatConversation,id:string,direction:string){
 const rows=chat.messages.filter(m=>m.id===id&&m.direction===direction&&(m.direction==="in"||m.direction==="out"));
 return rows.length===1?rows[0]:undefined;
}
export function localMessageAction(chat:ChatConversation,actor:ChatActor,id:string,direction:string,action:MessageAction,requestId:string,now:string){
 if(chat.requests.includes(requestId))return null;
 if(!["hide","restore","star","unstar"].includes(action))throw new Error("Operação local inválida.");
 const next=structuredClone(chat),message=actionableMessage(next,id,direction);
 if(!message)throw new Error("Mensagem não localizada.");
 if(action==="hide")message.hiddenLocally={at:now,by:actor.username};
 if(action==="restore")delete message.hiddenLocally;
 if(action==="star")message.starred=true;
 if(action==="unstar")delete message.starred;
 next.requests=[...next.requests,requestId].slice(-1500);
 // Keep original text and queue timestamps intact; hiding is reversible and
 // never changes SLA, unread status, consent or automatic reply decisions.
 return next;
}
export function validateRemoteAction(message:ChatMessage,action:MessageAction,accountNumber:string,instance:string,channel:string,now:number,remoteMutationsSafe:boolean){
 if(message.hiddenLocally||message.remoteAction?.status==="pending"||message.remoteAction?.status==="unknown"||message.remoteAction?.action==="deleteEveryone"&&message.remoteAction.status==="accepted")throw new Error("Confira a situação da mensagem antes de outra operação.");
 if(!accountNumber||message.origin?.accountNumber!==accountNumber||message.origin.instance!==instance||message.origin.channel!==channel)throw new Error("Origem histórica não confirmada.");
 if(action==="react")return;
 if(!remoteMutationsSafe)throw new Error("Exclusão e edição no WhatsApp ainda aguardam homologação do provedor.");
 if(message.direction!=="out"||(message.status&&message.status!=="accepted"))throw new Error("Apenas mensagens enviadas por este número podem ser alteradas.");
 const age=now-Date.parse(message.at);
 if(!Number.isFinite(age)||age<0||age>(action==="edit"?15*60_000:48*60*60_000))throw new Error("Prazo para alterar a mensagem encerrado.");
 if(action==="edit"&&message.mediaKind)throw new Error("A edição está disponível apenas para texto.");
}
export async function verifiedProviderKey(config:EvolutionConfig,phone:string,message:ChatMessage,fetcher:typeof fetch=fetch){
 const id=message.providerMessageId||message.id;
 if(!/^[A-Za-z0-9_-]{1,512}$/.test(id)||!/^[1-9]\d{9,14}$/.test(phone))throw new Error("Mensagem inválida.");
 const url=new URL("chat/findMessages/"+encodeURIComponent(config.instance),config.base.href.replace(/\/$/,"")+"/");
 const response=await fetcher(url,{method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},body:JSON.stringify({where:{key:{id}},offset:2,page:1}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!response.ok||!response.body)throw new Error("Mensagem original indisponível.");
 const reader=response.body.getReader(),parts:Buffer[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512*1024){await reader.cancel();throw new Error("Registro muito grande.");}parts.push(Buffer.from(value));}}finally{reader.releaseLock();}
 const page=record(record(JSON.parse(Buffer.concat(parts).toString("utf8"))).messages);
 if(page.total!==1||!Array.isArray(page.records)||page.records.length!==1)throw new Error("Origem da mensagem não confirmada.");
 const row=record(page.records[0]),key=record(row.key),event={instance:config.instance,event:"MESSAGES_UPSERT",data:row};
 const parsed=(message.direction==="in"?parseEvolutionInbound:parseEvolutionOutbound)(event,config.instance)[0];
 const tolerance=message.direction==="out"&&message.providerMessageId&&message.origin?.accountNumber?120000:1000;
 if(!parsed||parsed.id!==id||parsed.phone!==phone||key.remoteJid!==phone+"@s.whatsapp.net"||key.deleted===true||Math.abs(Date.parse(parsed.at)-Date.parse(message.editedAt||message.at))>tolerance)throw new Error("Mensagem não pertence a esta conversa.");
 return {id,remoteJid:phone+"@s.whatsapp.net",fromMe:message.direction==="out"};
}
export function providerMutationAccepted(action:MessageAction,target:{id:string;remoteJid:string;fromMe:boolean},result:unknown){
 const r=record(result),key=record(r.key),m=record(r.message);
 if(key.remoteJid!==target.remoteJid||key.fromMe!==true||typeof key.id!=="string"||!key.id)return false;
 if(action==="react"){
  const reaction=record(m.reactionMessage),quoted=record(reaction.key);
  return quoted.id===target.id&&quoted.remoteJid===target.remoteJid&&quoted.fromMe===target.fromMe;
 }
 const protocol=record(m.protocolMessage??record(record(m.editedMessage).message).protocolMessage),edited=record(protocol.key);
 return edited.id===target.id&&edited.remoteJid===target.remoteJid&&edited.fromMe===target.fromMe;
}

export function applyProviderReaction(chat:ChatConversation|null,event:{targetId:string;targetDirection:"in"|"out";fromMe:boolean;reaction:string;at:string},origin:{accountNumber?:string;instance:string;channel:string}){
 if(!chat||!origin.accountNumber)return null;
 const next=structuredClone(chat),matching=next.messages.filter(m=>m.direction===event.targetDirection&&(m.providerMessageId||m.id)===event.targetId&&m.origin?.accountNumber===origin.accountNumber&&m.origin?.instance===origin.instance&&m.origin?.channel===origin.channel);
 if(matching.length!==1)return null;
 const message=matching[0];
 const previous=event.fromMe?message.ownReactionAt:message.customerReactionAt;
 if(previous&&Date.parse(previous)>=Date.parse(event.at))return null;
 if(event.fromMe){message.ownReaction=event.reaction||undefined;message.ownReactionAt=event.at;}
 else{message.customerReaction=event.reaction||undefined;message.customerReactionAt=event.at;}
 return next;
}
