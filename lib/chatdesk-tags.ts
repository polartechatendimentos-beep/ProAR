// Etiquetas da conversa na Central de Atendimento.
// Referências: etiquetas coloridas editáveis pelo atendente e filtro da fila por etiqueta
// (ChatGuru, Kommo). Tudo aqui é cálculo puro: não grava dados nem envia mensagens.
import type { ChatConversation } from "./chatdesk-local";

/** Limite de etiquetas por conversa (o mesmo usado pelas automações). */
export const chatTagLimit = 20;
/** Tamanho máximo de cada etiqueta, igual ao das automações. */
export const chatTagMaxLength = 30;

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

/** Remove espaços extras; devolve "" quando não sobra texto. */
export function normalizeChatTag(value: unknown) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/** Mesma etiqueta, sem diferenciar maiúsculas e acentos ("Orçamento" = "orcamento"). */
export function sameChatTag(a: string, b: string) {
  return fold(normalizeChatTag(a)) === fold(normalizeChatTag(b));
}

/**
 * Valida a lista completa de etiquetas enviada pelo atendente.
 * Mantém a primeira grafia de cada etiqueta e a ordem em que foram informadas.
 */
export function validateChatTags(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("Envie a lista de etiquetas.");
  const tags: string[] = [];
  for (const raw of value) {
    const tag = normalizeChatTag(raw);
    if (!tag) continue;
    if (tag.length > chatTagMaxLength) throw new Error(`Cada etiqueta deve ter até ${chatTagMaxLength} caracteres.`);
    if (/[<>]/.test(tag)) throw new Error("As etiquetas não podem conter os sinais < ou >.");
    if (!tags.some(existing => sameChatTag(existing, tag))) tags.push(tag);
  }
  if (tags.length > chatTagLimit) throw new Error(`Use até ${chatTagLimit} etiquetas por conversa.`);
  return tags;
}

/** Diferença entre as etiquetas atuais e as novas, para o histórico da conversa. */
export function chatTagChanges(before: readonly string[] | undefined, after: readonly string[]) {
  const previous = before ?? [];
  return {
    added: after.filter(tag => !previous.some(old => sameChatTag(old, tag))),
    removed: previous.filter(old => !after.some(tag => sameChatTag(old, tag))),
  };
}

/** A conversa tem a etiqueta? Sem etiqueta escolhida, todas passam. */
export function chatHasTag(chat: Pick<ChatConversation, "tags">, tag: string) {
  if (!normalizeChatTag(tag)) return true;
  return (chat.tags ?? []).some(item => sameChatTag(item, tag));
}

/** Etiquetas em uso na fila, da mais usada para a menos usada, para o filtro. */
export function queueTagOptions(items: readonly Pick<ChatConversation, "tags">[]) {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const item of items) {
    const seen = new Set<string>();
    for (const raw of item.tags ?? []) {
      const tag = normalizeChatTag(raw);
      const key = fold(tag);
      if (!tag || seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key);
      if (entry) entry.count += 1; else counts.set(key, { tag, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "pt-BR"));
}
