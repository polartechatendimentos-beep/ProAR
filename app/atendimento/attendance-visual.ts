type ConversationVisualState = {
  urgent: boolean;
  waiting: boolean;
  waitingMinutes: number;
};

export function attendanceTone(
  status: ConversationVisualState,
  stage: string,
  assignee?: string | null,
) {
  if (stage === "Concluído") return "neutral";
  if (status.urgent || (status.waiting && status.waitingMinutes > 1440)) return "critical";
  if (status.waiting && status.waitingMinutes >= 60) return "waiting";
  if (assignee?.trim() || stage === "Em atendimento") return "active";
  if (stage === "Novo contato" || stage === "Orçamento") return "opportunity";
  return "neutral";
}

export function attendanceAvatar(name: string, stableKey: string) {
  const words = name.normalize("NFC").trim().match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const initials = words.slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase("pt-BR") || "?";
  const hue = Array.from(stableKey || name).reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0, 0) % 5;
  return { initials, hue };
}

/** Compact queue presentation only. Remove precisely the automatic PolarTech
 * signature when the outgoing operator identity corroborates the header.
 * Unknown senders, searches, quoted/inbound text and history stay untouched. */
export function attendancePreviewText(message?: {
  direction: string; text: string; actor?: string; status?: string;
  assistantReplyKey?: string; assistantNudge?: boolean;
}) {
  const text = message?.text || "";
  if (message?.direction !== "out" || !message.actor || !message.status ||
      message.actor === "local-assistant" || message.actor === "technical-relay" ||
      message.assistantReplyKey || message.assistantNudge) return text;
  const match = /^\*([^*\r\n]{1,100}) - Polartech ❄️:\*\n([\s\S]+)$/.exec(text);
  if (!match || !match[2].trim()) return text;
  const identity = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR").replace(/[. _-]+/g, "");
  if (identity(match[1]) !== identity(message.actor)) return text;
  return match[2];
}
