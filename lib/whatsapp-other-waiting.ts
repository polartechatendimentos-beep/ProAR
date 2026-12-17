// Conversas aguardando resposta nos outros números de WhatsApp (2, 3 e 4).
// A Caixa de entrada mostra só o número principal; este total vira um selo em "Outros WhatsApps"
// para que nenhum cliente fique esquecido em outro número. Usa a mesma regra da fila unificada.
import { chatQueuePriority, type ChatConversation } from "./chatdesk-local.ts";

export const otherWhatsAppChannels = ["2", "3", "4"] as const;

export function countWaitingChats(items: readonly ChatConversation[], companyId: string, now: number) {
  return items.filter(chat => chat.companyId === companyId && chatQueuePriority(chat, now).waiting).length;
}

export function otherWaitingLabel(count: number) {
  if (count <= 0) return "";
  return count === 1 ? "1 conversa aguardando em outro número" : `${count} conversas aguardando em outros números`;
}
