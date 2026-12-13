import test from "node:test";
import assert from "node:assert/strict";
import {updateServiceIntake} from "../lib/chatdesk-local.ts";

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
