export type ChannelState = "open" | "connecting" | "close";

export function whatsappChannelNotice(previous: ChannelState | undefined, current: ChannelState | undefined, failed: boolean) {
  if (failed) return "Não foi possível confirmar a conexão do WhatsApp.";
  if (current === "close" && previous === "open") return "O WhatsApp perdeu a conexão. Confira o aparelho vinculado.";
  if (current === "close") return "WhatsApp desconectado.";
  return undefined;
}

export function lastChannelEvent(rows: readonly {payload?: {companyId?: string; at?: string}}[], companyId: string) {
  const record = rows[0]?.payload;
  if (record?.companyId !== companyId || typeof record.at !== "string" || !Number.isFinite(Date.parse(record.at))) return undefined;
  return record.at;
}
