import test from "node:test";
import assert from "node:assert/strict";
import {defaultChatQuickReplies,pilotReplyPlan,updateServiceIntake,validateChatQuickReplies} from "../lib/chatdesk-local.ts";

test("triagem conserva o código informado e admite correção explícita da frequência", () => {
  let intake;
  const messages=[];
  function receive(text) {
    const id=String(messages.length+1);
    messages.push({id,direction:"in",text,at:new Date(1797100000000+messages.length*1000).toISOString()});
    intake=updateServiceIntake(intake,messages,id);
    return intake;
  }
  receive("Não está gelando. O painel mostra código de erro: e04-A. O problema é intermitente.");
  assert.equal(intake.errorCode,"e04-A");
  assert.equal(intake.faultFrequency,"Intermitente");
  receive("A manutenção contínua ficou para a próxima semana.");
  assert.equal(intake.faultFrequency,"Intermitente");
  receive("Não é problema contínuo.");
  assert.equal(intake.faultFrequency,"Intermitente");
  receive("O problema é contínuo. O correto é erro E-07.");
  assert.equal(intake.faultFrequency,"Contínuo");
  assert.equal(intake.errorCode,"E-07");
  receive("O orçamento é 2026 e a visita ficou para as 15h.");
  assert.equal(intake.errorCode,"E-07");
});

test("funcionamento da máquina exige relato explícito e aceita atualização do cliente",()=>{
  const messages=[];
  let intake;
  function receive(text) {
    const id=String(messages.length+1);
    messages.push({id,direction:"in",text,at:new Date(1797100000000+messages.length*1000).toISOString()});
    intake=updateServiceIntake(intake,messages,id);
    return intake.operatingSymptom;
  }
  assert.equal(receive("O ar não está gelando"),undefined);
  assert.equal(receive("O ar não liga."),"Não liga");
  assert.equal(receive("Na verdade, o aparelho liga, mas não refrigera."),"Liga, mas não refrigera");
  assert.equal(intake.service,"Avaliação técnica");
  assert.equal(receive("O ar não liga?"),"Liga, mas não refrigera");
  assert.equal(receive("Meu telefone não liga"),"Liga, mas não refrigera");
  assert.equal(receive("Agora não liga mais"),"Não liga");
});

test("quantidade da solicitação distingue capacidade, pagamento, grupos e correções",()=>{
  const messages=[];
  let intake;
  function receive(text){
    const id=String(messages.length+1);
    messages.push({id,direction:"in",text,at:new Date(1797100000000+messages.length*1000).toISOString()});
    intake=updateServiceIntake(intake,messages,id);
    return intake.applianceCount;
  }
  assert.equal(receive("Orçamento para higienização de três splits de 12.000 BTUs"),3);
  assert.equal(receive("Consigo pagar em 10 parcelas?"),3);
  assert.equal(receive("São dois equipamentos ou quatro equipamentos?"),3);
  assert.equal(receive("São 2 splits na sala e 3 aparelhos na cozinha"),3);
  assert.equal(receive("Corrigindo, são 4 aparelhos no total."),4);
  assert.equal(receive("Eram mais de 5 equipamentos"),4);
  assert.equal(receive("Não são 6 aparelhos"),4);
  assert.equal(receive("Dois aparelhos não gelam"),2);
});

test("triagem preserva início do sintoma e diferencia água de suspeita de fluido", () => {
  const messages = [];
  let intake;
  function receive(text) {
    const id = String(messages.length + 1);
    messages.push({id, direction: "in", text, at: new Date(1797100000000 + messages.length * 1000).toISOString()});
    intake = updateServiceIntake(intake, messages, id);
    return intake;
  }
  assert.equal(receive("A máquina está vazando água desde ontem.").since, "desde ontem");
  assert.equal(intake.leakReport, "Água relatada");
  assert.equal(receive("Estou esperando o orçamento desde segunda.").since, "desde ontem");
  assert.equal(receive("O defeito começou há dois dias.").since, "há dois dias");
  assert.equal(receive("Não há vazamento de gás.").leakReport, "Água relatada");
  assert.equal(receive("Suspeito de vazamento de fluido.").leakReport, "Suspeita de vazamento de fluido");
  assert.equal(intake.service, "Avaliação técnica");
});

test("etiqueta inacessível permite continuar sem inventar marca ou modelo", () => {
  const at = Date.UTC(2026, 10, 10, 14);
  const messages = ["O ar não liga.", "Etiqueta inacessível"].map((text, i) => ({
    text, at: new Date(at + i * 1000).toISOString(), id: String(i), direction: "in"
  }));
  const initial = updateServiceIntake(undefined, messages, "0");
  const intake = updateServiceIntake(initial, messages, "1");
  assert.equal(intake.labelInaccessible, true);
  assert.equal(intake.appliance, undefined);
  assert.ok(!intake.pending.some(item => item.includes("etiqueta")));
  const plan = pilotReplyPlan(messages, "1", new Date(at - 1000).toISOString(), at + 1000, false, false, intake);
  assert.equal(plan.handoff, true);
  assert.match(plan.reply, /etiqueta está inacessível/);
  assert.equal(intake.operatingSymptom, "Não liga");
});

test("acesso à unidade conserva restrições e admite dispensa posterior", () => {
  const messages = [];
  let intake;
  function receive(text) {
    const id = String(messages.length);
    messages.push({id, text, direction:"in", at:new Date(1797100000000 + 1000 * messages.length).toISOString()});
    intake = updateServiceIntake(intake, messages, id);
  }
  receive("A entrada exige autorização da direção.");
  assert.equal(intake.entryPermission, "Necessária segundo o cliente");
  receive("A UBS só recebe visitas depois das 16h.");
  assert.equal(intake.siteHours, "A UBS só recebe visitas depois das 16h");
  receive("Pode ser amanhã às 10h?");
  assert.equal(intake.siteHours, "A UBS só recebe visitas depois das 16h");
  receive("Não precisa de autorização para entrar.");
  assert.equal(intake.entryPermission, "Dispensada segundo o cliente");
  const replies = validateChatQuickReplies(defaultChatQuickReplies);
  assert.match(replies.find(row => row.shortcut === "/acesso").text, /autorização/);
  assert.match(replies.find(row => row.shortcut === "/ambiente").text, /equipamento fechado/);
});

test("restrições da primeira unidade não acompanham a correção do local", () => {
  const messages = [];
  let intake;
  for (const text of ["UBS Central", "A entrada exige autorização.", "A UBS só recebe visitas depois das 16h."]) {
    messages.push({id:String(messages.length), direction:"in", text, at:"2026-12-17T12:00:00Z"});
    intake = updateServiceIntake(intake, messages, messages.at(-1).id);
  }
  assert.equal(intake.site, "UBS Central");
  assert.ok(intake.entryPermission && intake.siteHours);
  messages.push({id:"corrigido", direction:"in", text:"Corrigindo, UBS Norte.", at:"2026-12-17T12:01:00Z"});
  const corrected = updateServiceIntake(intake, messages, "corrigido");
  assert.match(corrected.site, /UBS Norte/);
  assert.equal(corrected.entryPermission, undefined);
  assert.equal(corrected.siteHours, undefined);
});

test("retorno técnico conserva o relato original e aceita a correção", () => {
  let intake;
  const messages = [];
  function receive(text) {
    const id = String(messages.length);
    messages.push({id, text, direction:"in", at:new Date(1797100000000 + messages.length * 1000).toISOString()});
    intake = updateServiceIntake(intake, messages, id);
    return intake.serviceReturn;
  }
  assert.equal(receive("Preciso de retorno da instalação de ontem."), "Preciso de retorno da instalação de ontem");
  assert.equal(receive("Aguardo retorno do orçamento."), "Preciso de retorno da instalação de ontem");
  assert.equal(receive("Corrigindo, não é retorno."), undefined);
});

test("fumaça e odor de queimado acionam encaminhamento prioritário", () => {
  const at = Date.UTC(2026, 11, 17, 14);
  for (const text of ["O ar está fumegando", "Tem odor de queimado", "Saiu fumaça do aparelho"]) {
    const messages = [{id:"m", direction:"in", at:new Date(at).toISOString(), text}];
    const intake = updateServiceIntake(undefined, messages, "m");
    assert.equal(intake.urgent, true);
    const plan = pilotReplyPlan(messages, "m", new Date(at - 1000).toISOString(), at, false, false, intake);
    assert.equal(plan.key, "urgent");
    assert.equal(plan.handoff, true);
  }
});
