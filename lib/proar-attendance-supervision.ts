import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
export type SupervisionState="unverified"|"optout"|"human"|"handoff"|"failed"|"pending_delivery"|"waiting_customer"|"awaiting_response"|"answered"|"empty"|"closed";
type Summary={state:SupervisionState;reason:string;next:string;customer?:{text:string;at:string};reply?:{text:string;at:string;delivery:string};pendingQuestion?:string};
const visible=(m:ChatMessage)=>m.direction==="in"||m.direction==="out"||m.direction==="event"&&m.actor==="local-assistant"&&m.id.startsWith("local:")&&Boolean(m.status?.startsWith("blocked-"));
const accepted=(m:ChatMessage)=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.deliveryStatus!=="failed";
const brief=(m:ChatMessage)=>({text:m.mediaKind?"Anexo recebido: "+m.mediaKind:m.text.trim().slice(0,280),at:m.at});
/** Staff-only, derives current state from observed messages, not a model guess.
 * No history is borrowed across companies, connections or unverified accounts. */
export function attendanceSupervision(chat:ChatConversation,companyId:string,channel:string,accountNumber?:string):Summary{
 const blocked=(reason:string):Summary=>({state:"unverified",reason,next:"Confira o número e a origem antes de usar o contexto da IA."});
 if(chat.companyId!==companyId||(chat.channelId??"principal")!==channel||!accountNumber)return blocked("A origem desta conversa não está confirmada.");
 const history=chat.messages.filter(visible);
 const origin=history.at(-1)?.origin;
 if(history.some(m=>!m.origin?.accountNumber||m.origin.accountNumber!==accountNumber||m.origin.channel!==channel||!m.origin.instance||m.origin.instance!==origin?.instance))return blocked("Há mensagens antigas sem origem confirmada ou de outra conexão.");
 const last=history.at(-1);
 if(last?.hiddenLocally||last?.editedAt)return blocked("A última mensagem foi alterada ou ocultada; o contexto precisa de revisão.");
 const inbound=history.findLast(m=>m.direction==="in"&&!m.hiddenLocally&&!m.editedAt);
 const tail=history.findLastIndex(m=>m.direction==="out"&&m.actor!=="local-assistant");
 const assistant=history.slice(tail+1).findLast(m=>(m.direction==="out"||m.direction==="event")&&m.actor==="local-assistant"&&!m.hiddenLocally&&!m.editedAt);
 const customer=inbound?brief(inbound):undefined,reply=assistant?{...brief(assistant),delivery:assistant.status?.startsWith("blocked-")?"Envio bloqueado":assistant.deliveryStatus==="failed"?"Falha na entrega":assistant.deliveryStatus==="read"?"Lida":assistant.deliveryStatus==="delivered"?"Entregue":assistant.status==="accepted"?"Aceita pelo WhatsApp; entrega não confirmada":assistant.status==="processing"?"Preparando envio":assistant.status==="dispatching"?"Enviando":"Envio não confirmado"}:undefined;
 const base={customer,reply};
 if(chat.optOut)return {...base,state:"optout",reason:"Cliente solicitou interrupção.",next:"Não envie mensagens automáticas."};
 if(chat.stage==="Concluído")return {...base,state:"closed",reason:"Atendimento concluído.",next:"Nenhum retorno automático é necessário."};
 const technical=chat.technicalRelayOwner?activeTechnicalChatOwner(chat,Date.now()):null;
 if(last?.actor==="technical-relay"&&last.status!=="accepted")return {...base,state:"failed",reason:"Retorno técnico sem confirmação de envio.",next:"Confira o histórico original antes de repetir."};
 if(technical)return {...base,state:"human",reason:"Atendimento assumido pelo responsável técnico "+technical.name+".",next:"A IA permanece pausada; não reenvie pelo outro número."};
 if(chat.assignee||chat.botPaused&&!chat.assistantHandoffAt)return {...base,state:"human",reason:chat.assignee?"Atendimento sob responsabilidade da equipe.":"Assistente pausado manualmente.",next:"A equipe deve continuar; não há resposta automática prevista."};
 if(assistant?.status?.startsWith("blocked-")&&last===assistant)return {...base,state:"failed",reason:"Uma resposta automática foi bloqueada porque o atendimento mudou.",next:"Revise a conversa e continue manualmente se necessário."};
 if(assistant&&(assistant.deliveryStatus==="failed"||!["accepted","processing","dispatching"].includes(assistant.status??""))&&last===assistant)return {...base,state:"failed",reason:"Não há confirmação do último envio da IA.",next:"Confira o WhatsApp antes de repetir a resposta; evite enviar duas vezes."};
 if(chat.botPaused&&chat.assistantHandoffAt)return {...base,state:"handoff",reason:"A IA registrou o encaminhamento para a equipe.",next:"Revise os dados da ficha e assuma o atendimento."};
 if(!last)return {...base,state:"empty",reason:"Nenhuma mensagem disponível.",next:"Aguarde o primeiro contato."};
 if(last.direction==="in")return {...base,state:"awaiting_response",reason:"A última mensagem é do cliente.",next:channel==="principal"?"Confira se a IA respondeu ou se a equipe precisa assumir.":"A equipe deve responder; use a sugestão contextual se necessário."};
 if(last===assistant&&["processing","dispatching"].includes(assistant.status??""))return {...base,state:"pending_delivery",reason:"A resposta automática ainda está em processamento.",next:"Aguarde a confirmação do envio antes de responder novamente."};
 if(last===assistant&&accepted(assistant)){
  const pendingQuestion=assistant.text.match(/(?:^|[.!?]\s+)([^.!?\n]{4,250}\?)\s*$/u)?.[1]?.trim();
  if(pendingQuestion)return {...base,state:"waiting_customer",reason:"A IA fez uma pergunta; ainda não há nova resposta do cliente.",next:"Aguarde a informação solicitada ou continue manualmente se necessário.",pendingQuestion};
 }
 return {...base,state:"answered",reason:last===assistant?"A resposta da IA foi aceita pelo WhatsApp.":"Há uma resposta da equipe no histórico.",next:"Verifique se é necessário acompanhar este caso."};
}
