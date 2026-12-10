import test from "node:test";
import assert from "node:assert/strict";
import {
  explainChatAutomationMatch,
  matchChatAutomation,
  polartechChatAutomationTemplates,
  validateChatAutomationFlows,
} from "../lib/chatdesk-local.ts";

test("modelos de fluxo vêm pausados e são seguros para revisão antes de ativar", () => {
  assert.equal(polartechChatAutomationTemplates.length, 4);
  assert.deepEqual(polartechChatAutomationTemplates.map(flow => flow.enabled), [false, false, false, false]);
  assert.deepEqual(polartechChatAutomationTemplates.map(flow => flow.targetSector), ["Comercial", "Comercial", "Técnico", "PMOC"]);
  assert.doesNotThrow(() => validateChatAutomationFlows(polartechChatAutomationTemplates));
  assert.equal(matchChatAutomation(polartechChatAutomationTemplates, "Preciso de orçamento", "Geral"), null);
});

test("simulação seleciona o modelo certo por mensagem fictícia e conserva destino configurado", () => {
  const cases = [
    ["Quero um orçamento, por favor", "polartech_orcamento", "Comercial"],
    ["Preciso instalar aparelho", "polartech_instalacao", "Comercial"],
    ["O ar está pingando", "polartech_manutencao", "Técnico"],
    ["Preciso de PMOC", "polartech_pmoc", "PMOC"],
  ];
  for (const [text, id, sector] of cases) {
    const flows = polartechChatAutomationTemplates.map(flow => flow.id === id ? { ...flow, enabled: true } : flow);
    const matched = matchChatAutomation(flows, text, "Geral");
    assert.equal(matched?.id, id);
    const reason = explainChatAutomationMatch(matched, text, "Geral");
    assert.equal(reason.routedSector, sector);
    assert.ok(reason.matchedKeywords.length > 0);
  }
});

test("ordem da lista define a prioridade real e a explicação não inventa palavras reconhecidas", () => {
  const generic = { id:"generic", name:"Entrada geral", enabled:true, keywords:["preço"], matchMode:"any", sector:"Todos", response:"Olá" };
  const specific = { id:"specific", name:"Orçamento", enabled:true, keywords:["orçamento"], matchMode:"any", sector:"Todos", response:"Vamos cotar" };
  const text = "Quero orçamento e preço";
  assert.equal(matchChatAutomation([generic, specific], text, "Geral")?.id, "generic");
  assert.equal(matchChatAutomation([specific, generic], text, "Geral")?.id, "specific");
  const explanation = explainChatAutomationMatch(specific, text, "Geral");
  assert.deepEqual(explanation.matchedKeywords, ["orçamento"]);
  assert.equal(explanation.sector, "Geral");
});

test("simulação e trilha diagnosticam a mesma estratégia e respeitam exclusões",()=>{
  const rule={...polartechChatAutomationTemplates[0],enabled:true,keywords:["ar"],matchStrategy:"words",excludeKeywords:["cancelar"]};
  const flows=validateChatAutomationFlows([rule]);
  assert.equal(matchChatAutomation(flows,"preciso agendar", "Geral"),null);
  assert.equal(matchChatAutomation(flows,"Quero cancelar o ar", "Geral"),null);
  const matched=matchChatAutomation(flows,"Preciso de AR-condicionado", "Geral");
  const reason=explainChatAutomationMatch(matched,"Preciso de AR-condicionado","Geral");
  assert.equal(reason.matchStrategy,"words");
  assert.deepEqual(reason.matchedKeywords,["ar"]);
  assert.equal(matchChatAutomation([{...rule,matchStrategy:"exact"}],"preciso de ar", "Geral"),null);
});
