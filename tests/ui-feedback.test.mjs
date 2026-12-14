import assert from "node:assert/strict";
import test from "node:test";
import { inferFeedbackTone, fieldValidationNotice } from "../lib/ui-feedback.ts";

test("feedback classifica confirmações como sucesso",()=>{
  assert.equal(inferFeedbackTone("Cliente salvo com sucesso."),"success");
  assert.equal(inferFeedbackTone("Alterações salvas."),"success");
  assert.equal(inferFeedbackTone("Registro excluído."),"success");
});

test("feedback classifica falhas e conflitos",()=>{
  assert.equal(inferFeedbackTone("Falha ao salvar o cliente."),"error");
  assert.equal(inferFeedbackTone("Não foi possível concluir a operação."),"error");
  assert.equal(inferFeedbackTone("Conflito detectado: dados mais recentes preservados."),"warning");
});

test("feedback usa informação quando não há estado operacional evidente",()=>{
  assert.equal(inferFeedbackTone("Consulta finalizada."),"info");
});

test("classifica alterações como ciano e confirmações como verde",()=>{
  assert.equal(inferFeedbackTone("Dados cadastrais atualizados com sucesso."),"change");
  assert.equal(inferFeedbackTone("Cliente cadastrado com sucesso!"),"success");
});

test("não apresenta falha ou rascunho offline como salvamento confirmado",()=>{
  assert.equal(inferFeedbackTone("Não foi salvo. Confira o formulário."),"error");
  assert.equal(inferFeedbackTone("Alteração guardada neste aparelho. Aguardando sincronização."),"warning");
  assert.equal(inferFeedbackTone("Registro cancelado com histórico preservado."),"success");
  assert.equal(inferFeedbackTone("Operação cancelada sem alterações."),"info");
});
test("validação informa o problema sem revelar o conteúdo do formulário",()=>{
  const empty={valueMissing:false,typeMismatch:false,patternMismatch:false,tooShort:false,tooLong:false,rangeUnderflow:false,rangeOverflow:false,stepMismatch:false,badInput:false};
  assert.equal(fieldValidationNotice("email",{...empty,typeMismatch:true}),"Confira o formato do e-mail, como nome@empresa.com.br.");
  assert.equal(fieldValidationNotice("password",{...empty,valueMissing:true}),"Informe a senha.");
  assert.equal(fieldValidationNotice("number",{...empty,rangeOverflow:true}),"Confira o valor permitido para o campo indicado.");
});
