import assert from "node:assert/strict";
import { test } from "node:test";
import { validateChatQuickReplies, groupQuickRepliesByService } from "../lib/chatdesk-local.ts";

test("mantém modelos antigos e agrupa serviços configurados pela empresa", () => {
  const model = { shortcut: "/antigo", sector: "Todos", text: "Texto de teste" };
  const replies = validateChatQuickReplies([model, {...model, shortcut: "/foto", service: " Diagnóstico "}, {...model, shortcut: "/teste", service: "diagnóstico"}]);
  assert.deepEqual(replies[0], model);
  assert.equal(replies[1].service, "Diagnóstico");
  assert.deepEqual(groupQuickRepliesByService(replies).map(g => [g.service, g.replies.map(r => r.shortcut)]), [["Diagnóstico", ["/foto", "/teste"]], ["Geral", ["/antigo"]]]);
  for (const service of [42, "x".repeat(49)]) assert.throws(() => validateChatQuickReplies([{...model, service}]), /serviço/);
});
