import test from "node:test";
import assert from "node:assert/strict";
import {moduleVisualTone,orderVisualTone,employeeStatusTone} from "../lib/proar-visual-status.ts";
test("cores das ações são estáveis, sem trocar cores de fundo",()=>{
 assert.equal(moduleVisualTone("Central de pendências"),"amber");
 assert.equal(moduleVisualTone("Financeiro"),"emerald");
 assert.equal(moduleVisualTone("Relatórios"),"violet");
 assert.equal(moduleVisualTone("Não cadastrado"),"neutral");
});
test("situação explícita tem prioridade: encerrada ou cancelada não vira alerta histórico",()=>{
 assert.deepEqual(["Em aberto","Agendada","Em execução","Concluída","Atrasada","Aguardando peça","Cancelada",""].map(orderVisualTone),["cyan","cyan","violet","emerald","rose","amber","neutral","neutral"]);
 assert.equal(orderVisualTone("Aguardando faturamento"),"amber");
 assert.equal(orderVisualTone("Cancelada após atraso"),"neutral");
});

test("status de férias e afastamento não se confundem com funcionário disponível",()=>{
 assert.deepEqual(["Ativo","ATIVA","Em férias","Afastado","Inativo",""].map(employeeStatusTone),["emerald","emerald","amber","amber","neutral","neutral"]);
});
