import test from "node:test";
import assert from "node:assert/strict";
import { fillQuickReply, quickReplyValues, unfilledQuickReplyFields } from "../lib/chatdesk-quick-reply-vars.ts";

const context = { name: "MARIA aparecida silva", companyName: "PolarTech", orderId: "#OS-1024", agentName: "Tiago Viana" };

test("resposta rápida preenche nome, empresa, OS e atendente", () => {
  assert.equal(
    fillQuickReply("Olá, {{primeiro_nome}}! Aqui é {{ atendente }}, da {{empresa_nome}}. Sua OS {{os_numero}} está confirmada.", context),
    "Olá, Maria! Aqui é Tiago, da PolarTech. Sua OS OS-1024 está confirmada.",
  );
  assert.equal(fillQuickReply("Cadastro: {{nome_cliente}}", context), "Cadastro: MARIA aparecida silva");
});

test("sem o dado, a variável continua no texto para a equipe completar", () => {
  const text = fillQuickReply("Olá, {{primeiro_nome}}! OS {{os_numero}}.", { name: "5517999990000", companyName: "PolarTech" });
  assert.equal(text, "Olá, {{primeiro_nome}}! OS {{os_numero}}.");
  assert.deepEqual(unfilledQuickReplyFields(text), ["primeiro_nome", "os_numero"]);
  assert.equal(quickReplyValues({ name: "Cliente" }).primeiro_nome, "");
  assert.equal(quickReplyValues({ name: "+55 (17) 99999-0000" }).primeiro_nome, "");
});

test("variável desconhecida não é trocada e também bloqueia o envio", () => {
  const text = fillQuickReply("Valor: {{valor_base}}", context);
  assert.equal(text, "Valor: {{valor_base}}");
  assert.deepEqual(unfilledQuickReplyFields(text), ["valor_base"]);
});

test("texto sem variáveis fica igual e libera o envio", () => {
  const text = "Pode informar o endereço completo?";
  assert.equal(fillQuickReply(text, context), text);
  assert.deepEqual(unfilledQuickReplyFields(text), []);
});

test("nome com quebra de linha ou caracteres de controle é limpo", () => {
  assert.equal(quickReplyValues({ name: "João\n\u0007Pedro" }).nome_cliente, "João Pedro");
});

test("variável não cadastrada nunca é substituída por propriedade herdada",()=>{
 assert.equal(fillQuickReply("Olá {{constructor}} {{__proto__}}",{}),"Olá {{constructor}} {{__proto__}}");
});
