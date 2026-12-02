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
  const words = name.trim().match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  const initials = words.slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase("pt-BR") || "?";
  const hue = Array.from(stableKey || name).reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0, 0) % 5;
  return { initials, hue };
}
