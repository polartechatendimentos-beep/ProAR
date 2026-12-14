import test from "node:test";
import assert from "node:assert/strict";
import {technicalDraftPrompt} from "../lib/automation-technical-draft.ts";
test("rascunhos usam somente dados informados e instruções de segurança",()=>{
 const p=technicalDraftPrompt("report","Ruído relatado pelo cliente.",false);
 assert.match(p,/Ruído relatado pelo cliente/);assert.match(p,/Não invente execução/);assert.match(p,/Não autorize energização/);
 assert.match(technicalDraftPrompt("question","",true),/Nenhuma observação textual/);
 assert.match(technicalDraftPrompt("customer","Visita solicitada",false),/sem prometer/);
});
test("rejeita modo, entrada vazia e texto acima do limite",()=>{
 assert.throws(()=>technicalDraftPrompt("bad","texto",true));assert.throws(()=>technicalDraftPrompt("report"," ",false));assert.throws(()=>technicalDraftPrompt("report","x".repeat(1701),true));
});
