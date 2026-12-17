// Respostas rápidas da Central: atalho com "/" no campo de mensagem e variáveis no texto.
// Referências: atalhos "/" do ChatGuru e modelos com variáveis do Kommo e do Zoho.
// Tudo aqui é cálculo puro: o texto sempre volta para o campo para revisão antes do envio.
import type { ChatQuickReply } from "./chatdesk-local";

/** Quantas sugestões o menu mostra de uma vez. */
export const quickReplyMenuLimit = 8;

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

/**
 * O menu abre quando o rascunho inteiro é um atalho em digitação: começa com "/" e não tem espaço.
 * Devolve o termo digitado depois da barra ("" logo após digitar "/"), ou null quando não é atalho.
 */
export function quickReplySlashQuery(draft: string): string | null {
  const match = /^\/([^\s/]*)$/.exec(draft.trimStart());
  return match ? match[1] : null;
}

/** Atalhos que começam com o termo vêm primeiro; depois os que o contêm no atalho ou no texto. */
export function matchQuickReplies(replies: readonly ChatQuickReply[], term: string, limit = quickReplyMenuLimit) {
  const wanted = fold(term.replace(/^\//, "").trim());
  const ranked = replies.flatMap(reply => {
    const shortcut = fold(reply.shortcut.replace(/^\//, ""));
    if (!wanted) return [{ reply, rank: 0 }];
    if (shortcut.startsWith(wanted)) return [{ reply, rank: 0 }];
    if (shortcut.includes(wanted)) return [{ reply, rank: 1 }];
    if (fold(reply.text).includes(wanted)) return [{ reply, rank: 2 }];
    return [];
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.reply.shortcut.localeCompare(b.reply.shortcut, "pt-BR")).slice(0, limit).map(item => item.reply);
}

export type QuickReplyContext = {
  /** Nome do contato como está na conversa. */
  contactName?: string;
  companyName?: string;
  agentName?: string;
};

/** Variáveis aceitas no texto das respostas rápidas, para a tela de configuração. */
export const quickReplyVariables = ["{nome}", "{primeiro_nome}", "{empresa}", "{atendente}"] as const;

/** Nome que parece de pessoa: tem letras e não é o texto padrão de contato sem nome. */
function personName(value: string | undefined) {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!/\p{L}/u.test(name) || /^contato sem nome$/i.test(name)) return "";
  return name;
}

/**
 * Troca as variáveis pelos dados da conversa. Variável sem dado fica no texto,
 * para o atendente completar antes de enviar (nada é inventado).
 */
export function fillQuickReplyVariables(text: string, context: QuickReplyContext) {
  const name = personName(context.contactName);
  const values: Record<string, string> = {
    nome: name,
    primeiro_nome: name.split(" ")[0] ?? "",
    empresa: String(context.companyName ?? "").trim(),
    atendente: String(context.agentName ?? "").trim(),
  };
  return text.replace(/\{\s*(nome|primeiro_nome|empresa|atendente)\s*\}/gi, (token, key: string) => values[key.toLowerCase()] || token);
}
