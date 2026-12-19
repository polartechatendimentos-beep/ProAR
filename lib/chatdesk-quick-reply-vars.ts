// Variáveis das respostas rápidas do atendimento. Só preenchem o texto no campo de resposta para revisão;
// nada é enviado por aqui.

export type QuickReplyContext = { name?: string; companyName?: string; orderId?: string; agentName?: string };

export const quickReplyVariables = [
  { key: "primeiro_nome", label: "primeiro nome do cliente" },
  { key: "nome_cliente", label: "nome completo do cliente" },
  { key: "empresa_nome", label: "nome da empresa" },
  { key: "os_numero", label: "número da OS vinculada à conversa" },
  { key: "atendente", label: "seu primeiro nome" },
] as const;

const placeholder = /\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/gi;
const clean = (value: unknown) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

/** Um nome serve para "primeiro nome" só se tiver letras e não for o próprio telefone. */
function personName(value: unknown) {
  const text = clean(value);
  if (!text || !/\p{L}/u.test(text) || /^\+?[\d\s()-]+$/.test(text)) return "";
  if (/^(cliente|contato|desconhecido)(\s|$)/i.test(text)) return "";
  return text.slice(0, 80);
}

function firstWord(value: string) {
  const word = value.split(" ")[0] || "";
  return word ? word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1).toLocaleLowerCase("pt-BR") : "";
}

export function quickReplyValues(context: QuickReplyContext): Record<string, string> {
  const name = personName(context.name);
  return {
    primeiro_nome: firstWord(name),
    nome_cliente: name,
    empresa_nome: clean(context.companyName).slice(0, 100),
    os_numero: clean(context.orderId).replace(/^#/, "").slice(0, 40),
    atendente: firstWord(personName(context.agentName)),
  };
}

/** Troca as variáveis conhecidas que têm valor. As que ficam sem valor continuam visíveis para a equipe completar. */
export function fillQuickReply(text: string, context: QuickReplyContext) {
  const values = quickReplyValues(context);
  return text.replace(placeholder, (match, key: string) => {
    const normalized=key.toLowerCase();
    return Object.hasOwn(values,normalized)?values[normalized]||match:match;
  });
}

/** Variáveis ainda não preenchidas no texto (para não enviar "{{primeiro_nome}}" ao cliente). */
export function unfilledQuickReplyFields(text: string) {
  return [...new Set([...text.matchAll(placeholder)].map(match => match[1].toLowerCase()))];
}
