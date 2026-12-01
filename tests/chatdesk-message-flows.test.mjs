import assert from "node:assert/strict";
import test from "node:test";
import {messageFlowGroups,messageFlowDefaultTexts,previewMessageFlow,validateMessageFlowTexts} from "../lib/chatdesk-message-flows.ts";

test("os seis fluxos têm etapas únicas e todas as variáveis renderizam na prévia",()=>{
  assert.equal(messageFlowGroups.length,6);
  const entries=messageFlowGroups.flatMap(g=>g.steps.map(s=>[g.id+"."+s.id,s.text]));
  assert.equal(entries.length,20);
  assert.equal(new Set(entries.map(([id])=>id)).size,20);
  assert.deepEqual(validateMessageFlowTexts(messageFlowDefaultTexts),{});
  for(const [,text] of entries) assert.doesNotMatch(previewMessageFlow(text,"PolarTech"),/\{\{|\}\}/);
});
test("edita apenas textos conhecidos e preserva o isolamento da prévia",()=>{
  const edited={ "triagem.novo":"Olá de {{empresa_nome}}, {{primeiro_nome}}!" };
  assert.deepEqual(validateMessageFlowTexts(edited),edited);
  assert.equal(previewMessageFlow(edited["triagem.novo"],"PolarTech"),"Olá de PolarTech, Marina!");
  assert.equal(previewMessageFlow(edited["triagem.novo"],"Outra Empresa"),"Olá de Outra Empresa, Marina!");
  for(const value of [{enabled:true}, {"__proto__.x":"Texto"}, { "triagem.novo":"{{constructor}}" }, { "triagem.novo":"{{valor secreto}}" },{"triagem.novo":"x".repeat(1201)}]){
    assert.throws(()=>validateMessageFlowTexts(value));
  }
  assert.deepEqual(validateMessageFlowTexts({"triagem.novo":messageFlowDefaultTexts["triagem.novo"]}),{});
});
