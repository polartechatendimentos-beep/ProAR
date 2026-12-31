import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const actions=readFileSync("components/ChatdeskSystemActions.tsx","utf8");
const library=readFileSync("app/atendimento/ProspectLibrary.tsx","utf8");
const prospect=readFileSync("app/atendimento/ProspectPanel.tsx","utf8");
test("operational panels retain mounted drafts and explicit review before writes",()=>{
 assert.match(actions,/hidden=\{workbench&&actionView!=="operacao"\}/);
 assert.match(actions,/hidden=\{workbench&&actionView!=="audio"\}/);
 assert.match(actions,/BrazilianScheduleInput kind="date"/);
 assert.match(actions,/execute\?\{review:review!\.review\}/);
 assert.match(actions,/onClick=\{\(\)=>void run\(true\)\}/);
});
test("prospect draft toolbar remains outside research-only tab and campaign shortcut requires a saved clean research",()=>{
 assert.ok(library.indexOf('aria-label="Rascunho da pesquisa"')<library.indexOf('hidden={!libraryVisible}'));
 assert.match(library,/disabled=\{busy\|\|searchBusy\|\|dirty\|\|Boolean\(pipelinePlan\)/);
 assert.match(prospect,/libraryVisible=\{activeSubTab==="pesquisas"\}/);
 assert.match(prospect,/WhatsApp exige autorização registrada/);
});
