import type { ChatConversation } from "./chatdesk-local";
import { unansweredChats } from "./chatdesk-next-action.ts";

export function supervisionIndicators(conversations: ChatConversation[], now: number) {
  const waiting = unansweredChats(conversations, now);
  const longest = waiting.slice(0, Math.ceil(waiting.length / 10));
  const transferred = conversations.filter(chat => chat.queueActivity?.transferDates
    ? chat.queueActivity.transferDates.length > 0
    : chat.messages.some(message => message.direction === "event" && message.transfer));
  const meanMinutes = longest.length
    ? Math.round(longest.reduce((sum, entry) => sum + (now - entry.at), 0) / longest.length / 60000)
    : null;
  return {longest, transferred, meanMinutes, waitingCount:waiting.length};
}
