import type { ChatActor, ChatConversation, LocalChatSettings } from "./chatdesk-local";

type StatusChat = Pick<ChatConversation,"phone"|"botPaused"|"assignee"|"optOut"|"assistantHandoffAt"|"messages"|"queueActivity"|"stage">;

export function assistantPolicy(chat:StatusChat,settings?:Pick<LocalChatSettings,"botEnabled"|"botTestPhone">|null) {
  if(chat.optOut)return {label:"Envio bloqueado a pedido do cliente",tone:"danger"};
  if(chat.assignee)return {label:"Com a equipe · assistente pausado",tone:"attention"};
  if(chat.botPaused)return {label:chat.assistantHandoffAt?"A equipe precisa continuar · assistente pausado":"Assistente pausado",tone:"attention"};
  if(settings && !settings.botEnabled)return {label:"Assistente geral desligado",tone:"neutral"};
  if(settings?.botTestPhone && settings.botTestPhone!==chat.phone)return {label:"Fora do número de teste",tone:"neutral"};
  if(settings?.botTestPhone)return {label:"Número de teste liberado",tone:"neutral"};
  return null;
}

export function canQuickReleaseAssistant(chat:StatusChat & Pick<ChatConversation,"sector">,actor:ChatActor) {
  return chat.botPaused && !chat.assignee && !chat.optOut && !chat.assistantHandoffAt && chat.stage!=="Concluído"
    && (actor.admin || (actor.sectors.includes(chat.sector) && actor.writeSectors.includes(chat.sector)));
}

export function latestMessageOutcome(chat:StatusChat) {
  const inbound=chat.queueActivity?.incoming ?? chat.messages.findLast(row=>row.direction==="in");
  const outbound=chat.queueActivity?.lastOutbound ?? chat.messages.findLast(row=>row.direction==="out");
  if(!inbound)return null;
  if(!outbound || !(Date.parse(outbound.at)>Date.parse(inbound.at)))return "Última mensagem recebida · sem resposta posterior registrada";
  if(outbound.deliveryStatus==="failed")return "Falha de entrega informada pelo WhatsApp";
  if(outbound.deliveryStatus==="read")return "Resposta lida no WhatsApp";
  if(outbound.deliveryStatus==="delivered")return "Resposta entregue no WhatsApp";
  if(outbound.status==="accepted")return "Envio aceito · entrega não confirmada";
  if(["processing","dispatching"].includes(outbound.status||""))return "Envio em processamento";
  if(["blocked-context","blocked-optout"].includes(outbound.status||""))return "Resposta bloqueada antes do envio";
  if(outbound.status==="disconnected")return "Canal desconectado na tentativa de envio";
  return outbound.status?"Envio sem confirmação":"Resposta registrada · entrega não verificada";
}
