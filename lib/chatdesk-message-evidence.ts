import type { ChatMessage } from "./chatdesk-local.ts";

type Evidence = { label: string; detail: string; tone: "neutral" | "pending" | "confirmed" | "failed" };

export function attachmentProviderId(message: Pick<ChatMessage,"id"|"direction"|"providerMessageId"|"mediaKind">) {
  if (!message.mediaKind) return;
  const id = message.direction === "in" ? message.id : message.direction === "out" ? message.providerMessageId : undefined;
  if (id && /^[a-zA-Z0-9_-]{1,512}$/.test(id)) return id;
}

export function outgoingEvidence(message: Pick<ChatMessage,"status"|"deliveryStatus">): Evidence {
  if(message.deliveryStatus==="read")return {label:"Leitura informada",detail:"O WhatsApp informou a leitura.",tone:"confirmed"};
  if(message.deliveryStatus==="delivered")return {label:"Entrega confirmada",detail:"O WhatsApp informou a entrega.",tone:"confirmed"};
  if(message.deliveryStatus==="failed")return {label:"Falha na entrega",detail:"O WhatsApp informou falha. Confira antes de reenviar.",tone:"failed"};
  switch(message.status){
    case "archive-failed": return {label:"Falha ao arquivar",detail:"O PDF não foi encaminhado ao provedor.",tone:"failed"};
    case "blocked-context": return {label:"Envio interrompido",detail:"O contexto mudou antes da transmissão. Confira a revisão e a conversa.",tone:"neutral"};
    case "observed": return {label:"Envio registrado pelo WhatsApp",detail:"O WhatsApp registrou a mensagem da equipe e ainda não informou a entrega.",tone:"pending"};
    case "dispatching": return {label:"Envio em andamento",detail:"A tentativa chegou à etapa de envio. O WhatsApp ainda não confirmou.",tone:"pending"};
    case "processing": return {label:"Processamento registrado",detail:"O ProAR registrou a tentativa. O envio ainda não foi confirmado.",tone:"pending"};
    case "accepted": return {label:"Envio aceito pelo WhatsApp",detail:"Não há confirmação de entrega.",tone:"pending"};
    case "disconnected": return {label:"Envio não confirmado",detail:"O canal estava desconectado. Confira antes de reenviar.",tone:"failed"};
    case "blocked-optout": return {label:"Envio bloqueado",detail:"O cliente pediu a interrupção das mensagens.",tone:"neutral"};
    default: return {label:"Envio sem confirmação",detail:"O registro não comprova envio nem entrega.",tone:"pending"};
  }
}

/** Only retained messages are evidence. Never infer the webhook, actual receipt or reply linkage from a contact or a timestamp alone. */
export function latestChatEvidence(messages: readonly ChatMessage[]) {
  let incoming: ChatMessage|undefined, outgoing: ChatMessage|undefined;
  let incomingAt=-Infinity, outgoingAt=-Infinity;
  for(const message of messages){
    const at=Date.parse(message.at);
    if(!Number.isFinite(at))continue;
    if(message.direction==="in"&&at>=incomingAt){incoming=message;incomingAt=at;}
    if(message.direction==="out"&&at>=outgoingAt){outgoing=message;outgoingAt=at;}
  }
  return {incoming,outgoing,outbound:outgoing?outgoingEvidence(outgoing):undefined,outboundPrecedesInbound:Boolean(incoming&&outgoing&&outgoingAt<incomingAt)};
}

/** The caller supplies the conversation already authorized by the attendance API. */
export function chatAutomationHistory(messages: readonly ChatMessage[]) {
  return messages.filter(message =>
    message.actor === "local-assistant" || message.automationReason || message.automationAction
  ).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

export function chatAutomationEvidence(message: ChatMessage): string {
  if (message.direction === "out") return outgoingEvidence(message).label;
  if (message.status === "blocked-human") return "Bloqueada pela equipe";
  if (message.status === "blocked-optout") return "Bloqueada por solicitação do cliente";
  if (message.status === "blocked-context") return "Bloqueada por mudança no atendimento";
  return "Registrada";
}

export function documentDispatchHistory(messages: ChatMessage[]) {
  return messages.filter(message => message.direction === "out" && (message.mediaKind === "documento" || message.budgetDocument))
    .map(message => ({
      id: message.id,
      at: message.at,
      name: message.mediaFileName?.trim() || (message.budgetDocument ? "Orçamento " + message.budgetDocument.id : "Documento sem nome registrado"),
      fileType: message.budgetDocument ? "PDF" : message.mediaFileName?.trim().match(/\.([a-z0-9]{1,10})$/i)?.[1].toUpperCase(),
      budgetVersion: message.budgetDocument?.version,
      evidence: outgoingEvidence(message)
    })).reverse().sort((a,b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}
