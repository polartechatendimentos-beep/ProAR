import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTags, sanitizeServiceNotes, fieldCustomerNotes } from "../lib/customer-service-notes.ts";
import { mobileFieldOrders } from "../lib/mobile-field.ts";

test("tags sem repetição, limitadas e aparadas", () => {
  assert.deepEqual(normalizeTags("VIP, vip ,Condomínio; condominio,, paga em dia"), ["VIP", "Condomínio", "paga em dia"]);
  assert.equal(normalizeTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 12);
});

test("notas de atendimento saneadas e projeção para o técnico", () => {
  const n = sanitizeServiceNotes({ accessNotes: "  Interfone 12 ", contactChannel: "Fax", contactWindow: "após 17h", tags: ["a"] });
  assert.deepEqual(n, { accessNotes: "Interfone 12", contactChannel: "", contactWindow: "após 17h", tags: ["a"] });
  assert.deepEqual(fieldCustomerNotes({ accessNotes: "Cachorro solto", contactChannel: "WhatsApp", doc: "123", tags: ["VIP"] }), { accessNotes: "Cachorro solto", contact: "WhatsApp" });
  assert.equal(fieldCustomerNotes({ tags: ["VIP"] }), undefined);
  assert.equal(fieldCustomerNotes(undefined), undefined);
});

test("a projeção do app continua sem dados do cliente por padrão", () => {
  const [order] = mobileFieldOrders([{ id: "OS-1", client: "A", status: "Agendada", tech: "Pedro" }], { username: "pedro", displayName: "Pedro", role: "Técnico" });
  assert.equal(order.customerNotes, undefined);
});
