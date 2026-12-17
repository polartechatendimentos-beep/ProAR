import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { applyChatCommand } from "../lib/chatdesk-local.ts";
import { chatHasTag, chatTagChanges, queueTagOptions, validateChatTags } from "../lib/chatdesk-tags.ts";
import { matchesWorkFilter, workFilters } from "../lib/chatdesk-work-filter.ts";
import { fillQuickReplyVariables, matchQuickReplies, quickReplySlashQuery } from "../lib/chatdesk-quick-reply.ts";

const actor = { username: "jose", displayName: "José da Silva", role: "Comercial", admin: false, sectors: ["Comercial"], writeSectors: ["Comercial"], canWrite: true };
const reader = { ...actor, username: "ana", displayName: "Ana", writeSectors: [] };
const chat = (extra = {}) => ({ companyId: "a", phone: "5517999990000", name: "Kaio Casarotti", sector: "Comercial", stage: "Em atendimento", assignee: "", revision: 1, botPaused: false, optOut: false, messages: [{ id: "M1", direction: "in", text: "Quero um orçamento", at: "2026-12-17T10:00:00Z" }], requests: [], updatedAt: "2026-12-17T10:00:00Z", ...extra });
const id = n => `00000000-0000-4000-a000-00000000000${n}`;

test("etiquetas: limpa espaços, ignora repetidas sem diferenciar acento e maiúscula e respeita limites", () => {
  assert.deepEqual(validateChatTags(["  Orçamento ", "orcamento", "Venda  rápida", ""]), ["Orçamento", "Venda rápida"]);
  assert.throws(() => validateChatTags("Orçamento"), /lista/);
  assert.throws(() => validateChatTags(["x".repeat(31)]), /30 caracteres/);
  assert.throws(() => validateChatTags(["<b>"]), /< ou >/);
  assert.throws(() => validateChatTags(Array.from({ length: 21 }, (_, i) => `t${i}`)), /20 etiquetas/);
  assert.deepEqual(chatTagChanges(["Orçamento", "PMOC"], ["orcamento", "Urgente"]), { added: ["Urgente"], removed: ["PMOC"] });
});

test("etiquetas: filtro e opções da fila contam cada conversa uma vez, da mais usada para a menos usada", () => {
  const items = [{ tags: ["Orçamento", "orcamento"] }, { tags: ["PMOC", "Orçamento"] }, { tags: [] }, {}];
  assert.deepEqual(queueTagOptions(items), [{ tag: "Orçamento", count: 2 }, { tag: "PMOC", count: 1 }]);
  assert.equal(chatHasTag({ tags: ["Orçamento"] }, "ORCAMENTO"), true);
  assert.equal(chatHasTag({ tags: ["Orçamento"] }, "PMOC"), false);
  assert.equal(chatHasTag({}, ""), true);
});

test("comando de etiquetas grava a lista, registra a diferença no histórico e não duplica a operação", () => {
  const first = applyChatCommand(chat({ tags: ["Novo contato"] }), actor, { requestId: id(1), action: "tags", tags: ["Novo contato", "Orçamento"] }, "2026-12-17T10:05:00Z");
  assert.deepEqual(first.chat.tags, ["Novo contato", "Orçamento"]);
  const event = first.chat.messages.at(-1);
  assert.equal(event.direction, "event");
  assert.match(event.text, /Etiquetas alteradas por José da Silva: \+ Orçamento\./);
  assert.equal(applyChatCommand(first.chat, actor, { requestId: id(1), action: "tags", tags: [] }, "2026-12-17T10:06:00Z").replay, true);

  const cleared = applyChatCommand(first.chat, actor, { requestId: id(2), action: "tags", tags: [] }, "2026-12-17T10:07:00Z").chat;
  assert.equal("tags" in cleared, false);
  assert.match(cleared.messages.at(-1).text, /− Novo contato, − Orçamento/);

  assert.throws(() => applyChatCommand(first.chat, actor, { requestId: id(3), action: "tags", tags: ["orcamento", "NOVO CONTATO"] }, "2026-12-17T10:08:00Z"), /não mudaram/);
  assert.throws(() => applyChatCommand(chat(), reader, { requestId: id(4), action: "tags", tags: ["Orçamento"] }, "2026-12-17T10:08:00Z"), /Acesso negado/);
  assert.throws(() => applyChatCommand(chat(), actor, { requestId: id(5), action: "tags", tags: "Orçamento" }, "2026-12-17T10:08:00Z"), /lista/);
});

test("filtro de prazo mostra só conversas abertas em risco ou com prazo estourado", () => {
  assert.equal(workFilters.atRisk, "Prazo em risco ou estourado");
  const open = chat();
  assert.equal(matchesWorkFilter(open, "atRisk", 0, false, "em risco"), true);
  assert.equal(matchesWorkFilter(open, "atRisk", 0, false, "estourado"), true);
  assert.equal(matchesWorkFilter(open, "atRisk", 0, false, "no prazo"), false);
  assert.equal(matchesWorkFilter(open, "atRisk", 0, false, undefined), false);
  assert.equal(matchesWorkFilter(chat({ stage: "Concluído" }), "atRisk", 0, false, "estourado"), false);
});

test("atalho com barra abre o menu só quando o rascunho inteiro é um atalho e prioriza o começo do atalho", () => {
  assert.equal(quickReplySlashQuery("/"), "");
  assert.equal(quickReplySlashQuery("  /ag"), "ag");
  assert.equal(quickReplySlashQuery("/agenda amanhã"), null);
  assert.equal(quickReplySlashQuery("Olá /agenda"), null);
  assert.equal(quickReplySlashQuery("https://site"), null);
  const replies = [
    { shortcut: "/endereco", sector: "Todos", text: "Pode informar o endereço e a agenda?" },
    { shortcut: "/agenda", sector: "Todos", text: "Quais dias são melhores?" },
    { shortcut: "/pagamento", sector: "Financeiro", text: "Segue o boleto." },
  ];
  assert.deepEqual(matchQuickReplies(replies, "ag").map(item => item.shortcut), ["/agenda", "/pagamento", "/endereco"]);
  assert.deepEqual(matchQuickReplies(replies, "/END").map(item => item.shortcut), ["/endereco", "/agenda"]);
  assert.equal(matchQuickReplies(replies, "").length, 3);
  assert.equal(matchQuickReplies(replies, "xyz").length, 0);
});

test("variáveis das respostas rápidas usam os dados da conversa e ficam no texto quando falta o dado", () => {
  const text = "Olá, {primeiro_nome}! Aqui é {atendente}, da {empresa}. {Nome}, tudo bem?";
  assert.equal(fillQuickReplyVariables(text, { contactName: "Kaio  Casarotti", companyName: "Polartech", agentName: "Tiago" }), "Olá, Kaio! Aqui é Tiago, da Polartech. Kaio Casarotti, tudo bem?");
  assert.equal(fillQuickReplyVariables("Olá, {nome}! {empresa}", { contactName: "5517999990000" }), "Olá, {nome}! {empresa}");
  assert.equal(fillQuickReplyVariables("Olá, {nome}!", { contactName: "Contato sem nome" }), "Olá, {nome}!");
  assert.equal(fillQuickReplyVariables("Sem variáveis {outra}", { contactName: "Ana" }), "Sem variáveis {outra}");
});

test("a Central repassa as etiquetas à API e mostra o editor, o filtro e o menu de atalhos", async () => {
  const route = await readFile(new URL("../app/api/atendimento/route.ts", import.meta.url), "utf8");
  assert.match(route, /tags: Array\.isArray\(body\.tags\) \? body\.tags\.slice\(0, 50\) : undefined/);
  const page = await readFile(new URL("../app/atendimento/page.tsx", import.meta.url), "utf8");
  assert.match(page, /<ChatTagEditor [\s\S]*?onSave=\{tags=>command\("tags",\{tags\}\)\}/);
  assert.match(page, /aria-label="Filtrar etiqueta"/);
  assert.match(page, /role="listbox" aria-label="Respostas rápidas"/);
  assert.match(page, /chatServiceLevel\(item, queueClock, slaSettings/);
});
