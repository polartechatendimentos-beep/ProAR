import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { countWaitingChats, otherWaitingLabel } from "../lib/whatsapp-other-waiting.ts";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const page = await read("../app/atendimento/page.tsx");
const css = await read("../app/atendimento/workspace.module.css");
const extraCss = await read("../app/atendimento/additional-whatsapp.module.css");
const pipeline = await read("../app/atendimento/ChatCrmPipeline.tsx");

test("lista de outros WhatsApps não espreme as linhas (texto sobreposto)", () => {
  assert.match(extraCss, /\.unifiedList>button\{flex-shrink:0;/);
});

test("conversa ganha espaço: histórico com no mínimo 200 px e campo que cresce ao digitar", () => {
  const block = css.slice(css.indexOf("Espaço para a conversa (2026-12-17)"));
  assert.ok(block.length > 0);
  assert.match(block, /\.workspace \.messages \{min-height:200px!important\}/);
  assert.match(block, /\.composer>textarea \{[^}]*min-height:44px!important[^}]*field-sizing:content/);
  assert.match(block, /\.composer>\.slashMenu \{order:2;flex-basis:100%\}/);
  assert.match(block, /\.workspace \.chatIdentity h2 \{flex-basis:100%/);
});

test("supervisão da fila abre por cima da área de trabalho no computador, sem empurrar a tela", () => {
  assert.match(page, /<\/summary><div className=\{styles\.supervisionPanel\}><section className=\{styles\.deskOverview\}/);
  assert.match(page, /por setor e prioridade<\/small><\/div>\}<\/div><\/details>/);
  assert.match(css, /@media \(min-width:1101px\) \{\n  \.supervisionDisclosure \{position:relative;z-index:30\}/);
  assert.match(css, /\.supervisionDisclosure\[open\]>\.supervisionPanel \{position:absolute;/);
});

test("cartão da fila não repete o tempo de espera quando o prazo já estourou", () => {
  assert.match(page, /priority\.waiting && chatServiceLevel\(item,queueClock,serviceLevelSettings,queue\?\.settings\.businessHours\)\.state!=="estourado" \? <small className=\{styles\.waitingBadge\}>Aguardando resposta/);
});

test("funil mostra uma seção por vez e mantém a triagem antes dos indicadores", () => {
  assert.match(pipeline, /const crmViews=\[\{key:"triagem",label:"Triagem e prospecção"\},\{key:"oportunidades",label:"Oportunidades"\},\{key:"jornadas",label:"Jornadas e recuperação"\},\{key:"indicadores",label:"Indicadores"\}\]/);
  assert.match(pipeline, /useState<CrmView>\("triagem"\)/);
  assert.match(pipeline, /role="tablist" aria-label="Seções do funil"/);
  for (const view of ["triagem", "oportunidades", "jornadas", "indicadores"]) assert.ok(pipeline.includes(`{view==="${view}"&&<>`), view);
  // A conferência de uma ação (orçamento/OS) continua visível em qualquer seção.
  assert.ok(pipeline.lastIndexOf("</>}") < pipeline.indexOf("{confirmation&&<section"));
  assert.match(css, /\.crmViewTabs button\[aria-selected="true"\]/);
});

test("outros WhatsApps: conta só conversas da empresa que aguardam resposta e mostra no menu", () => {
  const waiting = { companyId: "a", phone: "1", stage: "Novo contato", optOut: false, assignee: "", messages: [{ id: "m1", direction: "in", text: "Oi", at: "2026-12-17T10:00:00Z" }] };
  const answered = { ...waiting, phone: "2", messages: [...waiting.messages, { id: "m2", direction: "out", text: "Olá", at: "2026-12-17T10:05:00Z", actor: "tiago" }] };
  const foreign = { ...waiting, phone: "3", companyId: "b" };
  assert.equal(countWaitingChats([waiting, answered, foreign], "a", Date.parse("2026-12-17T11:00:00Z")), 1);
  assert.equal(otherWaitingLabel(0), "");
  assert.equal(otherWaitingLabel(1), "1 conversa aguardando em outro número");
  assert.equal(otherWaitingLabel(8), "8 conversas aguardando em outros números");
  assert.match(page, /const otherWaiting=useOtherWhatsAppWaiting\(companyId,Boolean\(queue\)\);/);
  assert.match(page, /item==="Outros WhatsApps"&&otherWaiting>0&&<span className=\{styles\.inboxRailBadge\}/);
});
