/** Keep UTF-16 offsets into the original message for highlighting. */
export function messageMatches(text: string, query: string, limit = Infinity): [number, number][] {
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
  const term = fold(query.trim());
  if (!term) return [];
  let searchable = "";
  const offsets: number[] = [];
  let offset = 0;
  for (const char of text) {
    const segment = fold(char);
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
  message: {at: string; mediaKind?: string},
  filters: {from: string; to: string; media: string},
) {
  if (filters.media && message.mediaKind !== filters.media) return false;
  if (!filters.from && !filters.to) return true;
  const timestamp = Date.parse(message.at);
  if (!Number.isFinite(timestamp)) return false;
  const day = attendanceDate.format(timestamp);
  return (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
}
