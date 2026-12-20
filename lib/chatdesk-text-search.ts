function foldCharacter(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
}

const foldSearch = (value: string) => foldCharacter(value).replace(/\s+/gu, " ").trim();

/** Keep UTF-16 offsets into the original message for highlighting. */
export function messageMatches(text: string, query: string, limit = Infinity): [number, number][] {
  const term = foldSearch(query);
  if (!term) return [];
  let searchable = "";
  const offsets: number[] = [];
  let offset = 0;
  for (const char of text) {
    const space = /\s/u.test(char);
    const segment = space ? (searchable.endsWith(" ") ? "" : " ") : foldCharacter(char);
    searchable += segment;
    for (let i = 0; i < segment.length; i++) offsets.push(offset);
    offset += char.length;
  }
  const ranges: [number, number][] = [];
  let start = 0;
  while (ranges.length < limit) {
    const at = searchable.indexOf(term, start);
    if (at < 0) break;
    start = at + term.length;
    ranges.push([offsets[at], offsets[start] ?? text.length]);
  }
  return ranges;
}

export function messageMatch(text: string, query: string): [number, number] | null {
  return messageMatches(text, query, 1)[0] ?? null;
}

export function messagePreview(text: string, query: string) {
  const match = messageMatch(text, query);
  if (!match) return text;
  const before = Array.from(text.slice(0, match[0]));
  const after = Array.from(text.slice(match[1]));
  return (before.length > 24 ? "…" : "") + before.slice(-24).join("") +
    text.slice(...match) + after.slice(0, 48).join("") + (after.length > 48 ? "…" : "");
}

const attendanceDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});

export function matchesMessageFilters(
  message: { at: string; mediaKind?: string; direction?: string; actor?: string },
  filters: { from: string; to: string; media: string; sender?: string },
) {
  if (filters.media && message.mediaKind !== filters.media) return false;
  const sender = foldSearch(filters.sender || "");
  if (sender && (message.direction !== "out" || !foldSearch(message.actor || "").includes(sender))) return false;
  if (!filters.from && !filters.to) return true;
  const timestamp = Date.parse(message.at);
  if (!Number.isFinite(timestamp)) return false;
  const day = attendanceDate.format(timestamp);
  return (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
}

export const emptyMessageFilters = { from: "", to: "", media: "", sender: "" };

export function hasMessageFilters(filters: typeof emptyMessageFilters) {
  return Boolean(filters.from || filters.to || filters.media || filters.sender.trim());
}


export function matchesQueuePhone(stored: string, query: string) {
  const input = query.trim();
  if (!/^\+?[\d\s().-]+$/.test(input)) return false;
  const digits = input.replace(/\D/g, "");
  const storedDigits = stored.replace(/\D/g, "");
  const internationalPrefix = storedDigits.startsWith("00");
  const number = internationalPrefix ? storedDigits.slice(2) : storedDigits;
  if (!digits) return false;
  const national = !internationalPrefix && !stored.trim().startsWith("+") && /^[1-9][1-9](?:9\d{8}|[2-5]\d{7})$/.test(number);
  const explicitCountry = input.startsWith("+") || digits.startsWith("00");
  if (explicitCountry) {
    const international = input.startsWith("+") ? digits : digits.slice(2);
    return number === international || (national && "55" + number === international);
  }
  if (digits.length >= 10) {
    return digits === number || (number.length >= 12 && "55" + digits === number) || (national && digits === "55" + number);
  }
  if (digits.length >= 8) return number.endsWith(digits);
  return number.includes(digits);
}

export function matchesConversationSearch(chat: {
  name: string; phone: string; orderId?: string;
  intake?: { address?: string; district?: string; site?: string; room?: string; appliance?: string; capacity?: string };
  queueActivity?: { site?: string; linkedUnit?: string };
}, query: string) {
  const term = foldSearch(query);
  if (!term) return false;
  if (matchesQueuePhone(chat.phone, query)) return true;
  return [chat.name, chat.orderId, chat.intake?.address, chat.intake?.district,
    chat.intake?.site, chat.intake?.room, chat.intake?.appliance, chat.intake?.capacity,
    chat.queueActivity?.linkedUnit, chat.queueActivity?.site]
    .some(field => field && foldSearch(field).includes(term));
}

type MessagePreviewFields = { text: string; mediaKind?: string; mediaFileName?: string };

export function conversationMessageText(message?: MessagePreviewFields) {
  if (!message) return "";
  const missing = message.text === "Mensagem sem texto. Consulte o anexo no WhatsApp.";
  if (message.text?.trim() && !missing) return message.text;
  if (message.mediaKind) return ["Anexo de " + message.mediaKind, message.mediaFileName].filter(Boolean).join(" · ");
  return missing ? "Conteúdo indisponível no ProAR. Consulte a mensagem original no WhatsApp." : "";
}

export function queueMessageMatch<T extends MessagePreviewFields & {at: string; direction: string; actor?: string}>(
  messages: T[], query: string, filters: typeof emptyMessageFilters, identityMatch: boolean,
) {
  const eligible = (message: T) => (message.direction === "in" || message.direction === "out") && matchesMessageFilters(message, filters);
  return messages.findLast(message => eligible(message) && matchesMessageSearch(message, query))
    || (identityMatch && hasMessageFilters(filters) ? messages.findLast(eligible) : undefined);
}

export function queueMessagePreview(message: MessagePreviewFields, query: string) {
  const caption = conversationMessageText(message);
  const fileName = message.mediaFileName;
  const term = foldSearch(query);
  if (!term || !fileName || !foldSearch(fileName).includes(term)) return messagePreview(caption, query);
  if (caption.includes(fileName)) return messagePreview(caption, query);
  const filePreview = messagePreview(fileName, query);
  return foldSearch(caption).includes(term) ? messagePreview(caption, query) + " · " + filePreview : filePreview;
}

export function matchesMessageSearch(message: MessagePreviewFields, query: string) {
  const term = foldSearch(query);
  return !term || foldSearch(conversationMessageText(message)).includes(term) || Boolean(message.mediaFileName && foldSearch(message.mediaFileName).includes(term));
}

export function savedAttendanceSearches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const saved = new Map<string,string>();
  for (const value of raw.slice(0, 12)) {
    if (typeof value !== "string") continue;
    const term = value.trim().slice(0, 200);
    const key = foldSearch(term);
    if (key && !saved.has(key)) saved.set(key, term);
  }
  return [...saved.values()];
}

export function matchesGroupMessage(message: MessagePreviewFields & { author: string }, query: string, media: string) {
  if (media && message.mediaKind !== media) return false;
  return matchesMessageSearch(message, query) || foldSearch(message.author).includes(foldSearch(query));
}

export function mergeGroupMessages<T extends {id:string; at:number}>(loaded:T[], older:T[]) {
  const byId = new Map(loaded.map(message => [message.id, message]));
  for (const message of older) {
    if (!byId.has(message.id)) byId.set(message.id, message);
  }
  return [...byId.values()].sort((a,b)=>a.at-b.at);
}
