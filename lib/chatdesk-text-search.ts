/** Keep UTF-16 offsets into the original message for highlighting. */
export function messageMatch(text: string, query: string): [number, number] | null {
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
  const term = fold(query.trim());
  if (!term) return null;
  let searchable = "";
  const offsets: number[] = [];
  let offset = 0;
  for (const char of text) {
    const segment = fold(char);
    searchable += segment;
    for (let i = 0; i < segment.length; i++) offsets.push(offset);
    offset += char.length;
  }
  const at = searchable.indexOf(term);
  return at < 0 ? null : [offsets[at], offsets[at + term.length] ?? text.length];
}
