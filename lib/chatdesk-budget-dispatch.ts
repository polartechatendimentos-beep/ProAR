import { applyChatCommand, canReadChat, type ChatActor, type ChatConversation, type ChatMessage } from "./chatdesk-local.ts";
import { completeChatSend } from "./chatdesk-delivery.ts";

type Dispatch = {
  change: (transform: (chat: ChatConversation | null) => ChatConversation | null) => Promise<{changed: boolean; chat: ChatConversation | null}>;
  actor: ChatActor;
  requestId: string;
  filename: string;
  version: NonNullable<ChatMessage["budgetDocument"]>;
  text: string;
  archive: () => Promise<void>;
  recheck: () => Promise<boolean>;
  send: (caption: string) => Promise<string | undefined>;
};

export async function runBudgetDispatch({change, actor, requestId, filename, version, text, archive, recheck, send}: Dispatch) {
  const reservation = await change(current => {
    if (!current) return null;
    const result = applyChatCommand(current, actor, {requestId, action: "send", text}, new Date().toISOString());
    if (result.replay) return null;
    const message = result.chat.messages.find(item => item.id === requestId)!;
    message.mediaKind = "documento";
    message.mediaFileName = filename;
    message.budgetDocument = version;
    return result.chat;
  });
  if (!reservation.changed) {
    const previous = reservation.chat?.messages.find(item => item.id === requestId && item.direction === "out");
    if (!previous?.budgetDocument || previous.budgetDocument.id !== version.id || previous.budgetDocument.version !== version.version) return "conflict";
    if (previous.status === "archive-failed") return "archive-failed";
    if (previous.status === "blocked-context") return "blocked";
    if (previous.deliveryStatus === "failed") return "failed";
    if (previous.status === "accepted" && previous.providerMessageId) return "accepted";
    return previous.status === "unknown" ? "unknown" : "duplicate";
  }
  const update = (status: string, providerId?: string) =>
    change(current => completeChatSend(current, requestId, status, providerId));
  try {
    await archive();
  } catch {
    await update("archive-failed");
    return "archive-failed";
  }
  let unchanged = false;
  try { unchanged = await recheck(); } catch { /* A revisão precisa ser reconfirmada antes do envio. */ }
  if (!unchanged) {
    await update("blocked-context");
    return "blocked";
  }
  const claimed = await change(current => {
    if (!current || current.optOut || !canReadChat(actor, current) ||
        (!actor.admin && (!actor.writeSectors.includes(current.sector) || current.assignee !== actor.username))) return null;
    const message = current.messages.find(item => item.id === requestId);
    if (message?.status !== "processing") return null;
    const next = structuredClone(current);
    const dispatching = next.messages.find(item => item.id === requestId)!;
    dispatching.status = "dispatching";
    dispatching.dispatchAt = new Date().toISOString();
    return next;
  });
  if (!claimed.changed) {
    await update("blocked-context");
    return "blocked";
  }
  const caption = claimed.chat!.messages.find(item => item.id === requestId)!.text;
  let providerId: string | undefined;
  try { providerId = await send(caption); } catch { /* O provedor pode ter recebido o arquivo. */ }
  const completed = await update(providerId ? "accepted" : "unknown", providerId);
  const saved = completed.chat?.messages.find(item => item.id === requestId && item.direction === "out");
  if (saved?.deliveryStatus === "failed") return "failed";
  return providerId && saved?.providerMessageId === providerId && saved.status === "accepted" ? "accepted" : "unknown";
}
