import type { ChatMessage, ChatConversation } from "./chatdesk-local.ts";

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone:"America/Sao_Paulo", weekday:"short", hour:"2-digit", hourCycle:"h23",
});
const days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
export type TrafficSummary = { hours:Record<number,number>; answered:number; waitMs:number };

export function chatTraffic(messages: readonly ChatMessage[]): TrafficSummary {
  const summary: TrafficSummary = {hours:{}, answered:0, waitMs:0};
  let pending: number | undefined;
  const events = messages.filter(m => m.direction === "in" || m.direction === "out")
    .map(message => ({message, at:Date.parse(message.at)})).filter(e => Number.isFinite(e.at))
    .sort((a,b) => a.at-b.at);
  for (const {message, at} of events) {
    if (message.direction === "in") {
      const parts = clock.formatToParts(at);
      const day = days.indexOf(parts.find(part => part.type === "weekday")!.value);
      const hour = Number(parts.find(part => part.type === "hour")!.value);
      const slot = day * 24 + hour;
      summary.hours[slot] = (summary.hours[slot] ?? 0) + 1;
      pending ??= at;
    } else if (pending !== undefined && message.actor !== "local-assistant" && !message.assistantReplyKey &&
        !message.assistantNudge && !message.hoursNoticeFor && message.deliveryStatus !== "failed" &&
        (!message.status || ["accepted","observed","sent","delivered","read","played"].includes(message.status))) {
      summary.waitMs += at - pending;
      summary.answered++;
      pending = undefined;
    }
  }
  return summary;
}

export function trafficIndicators(summaries: TrafficSummary[]) {
  const hours = Array<number>(168).fill(0);
  let answered = 0, waitMs = 0;
  for (const summary of summaries) {
    answered += summary.answered;
    waitMs += summary.waitMs;
    for (const [slot,count] of Object.entries(summary.hours)) hours[Number(slot)] += count;
  }
  const peaks = days.map((_,day) => {
    const counts = hours.slice(day*24, day*24+24);
    const count = Math.max(...counts);
    return {count, hours:counts.flatMap((v,i) => count && v === count ? [i] : [])};
  });
  return {peaks, answered, meanMinutes:answered ? Math.round(waitMs / answered / 60000) : null};
}

export function trafficRows(chats: readonly ChatConversation[]) {
  return chats.flatMap(chat => {
    const summary = chat.queueActivity ? chat.queueActivity.traffic : chatTraffic(chat.messages);
    return summary ? [{chat, summary}] : [];
  });
}

export function trafficContributors(rows: ReturnType<typeof trafficRows>, slot: number | "wait") {
  return rows.flatMap(({chat, summary}) => {
    const count = slot === "wait" ? summary.answered : summary.hours[slot];
    return count ? [{chat, count}] : [];
  }).sort((a,b) => b.count - a.count || a.chat.phone.localeCompare(b.chat.phone));
}
