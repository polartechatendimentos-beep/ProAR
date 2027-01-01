import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { automaticFieldEvidence, fieldOrderStepFor, fieldOrderSteps } from "../lib/mobile-order-steps.ts";
import { mobileChecklist } from "../lib/mobile-service-checklists.ts";
import { fieldDateTime,hasFieldDraftChanges } from "../lib/mobile-field-presentation.ts";

test("requisitos continuam acessíveis na etapa certa e sem confirmação manual duplicada",()=>{
 const ids=fieldOrderSteps.map(item=>item.id);
 assert.deepEqual(ids,["chegada","execucao","conclusao"]);
 for(const service of ["Instalação","Higienização","Manutenção corretiva","Visita técnica"]){
  for(const item of mobileChecklist(service)){
   const target=fieldOrderStepFor(item.key);
   assert.ok(ids.includes(target));
   if(item.key==="checkin")assert.equal(target,"chegada");
   if(["afterPhoto","signature"].includes(item.key))assert.equal(target,"conclusao");
   if(item.required&&!automaticFieldEvidence.has(item.key))assert.equal(target,"execucao");
  }
 }
 assert.ok(automaticFieldEvidence.has("equipmentLabel"));
 assert.ok(automaticFieldEvidence.has("executedService"));
 assert.ok(!automaticFieldEvidence.has("vacuum"));
 assert.ok(!automaticFieldEvidence.has("measurements"));
});

test("editor mantém um botão de check-in, etapas ocultáveis e a confirmação real da conclusão",()=>{
 const source=readFileSync(new URL("../components/FieldOrderEditor.tsx",import.meta.url),"utf8");
 for(const id of fieldOrderSteps.map(step=>step.id))assert.ok(source.includes('hidden={step!=="'+id+'"||review}'));
 assert.equal((source.match(/execute\("start"\)/g)||[]).length,1);
 assert.match(source,/changeStep\("execucao"\):jumpTo\("checkin"\)/);
 assert.equal((source.match(/execute\("finish"\)/g)||[]).length,1);
 assert.equal((source.match(/execute\("save"\)/g)||[]).length,1);
 assert.match(source,/if\(action!=="start"&&!order\.checkInAt\)/);
 assert.match(source,/if\(!report\.trim\(\)\)\{setNotice\("Informe o serviço executado antes de registrar\."\);jumpTo\("executedService"\);return;\}if\(!online\)\{setNotice\("Sem internet\. O relatório continua no rascunho deste aparelho\."\);changeStep\("conclusao"\);return;\}void execute\("save"\)/);
 assert.match(source,/sent\.command\.action==="save"\?"conclusao":undefined/);
 const shell=readFileSync(new URL("../components/ProARFieldMobile.tsx",import.meta.url),"utf8");
 assert.match(shell,/initialStep=\{executionSavedFor===current.id\?"conclusao":undefined\}/);
 assert.match(source,/setStep\(fieldOrderStepFor\(key\)\)/);
 assert.match(source,/await saveOrderDraft\(scope,order\.id/);
 assert.match(source,/orderSubmissionConfirmed\(sent,body\)/);
 assert.match(source,/if\(pendingRequirements\.length\)jumpTo/);
});

test("o editor real renderiza a etapa de chegada ou execução conforme o check-in",async()=>{
 const { createRequire }=await import("node:module");
 const require=createRequire(import.meta.url);
 const ts=require("typescript");
 const React=require("react");
 const {renderToStaticMarkup}=require("react-dom/server");
 const content=readFileSync(new URL("../components/FieldOrderEditor.tsx",import.meta.url),"utf8");
 const output=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const named={
  "@/lib/mobile-order-steps":{fieldOrderSteps,fieldOrderStepFor,automaticFieldEvidence},
  "@/lib/mobile-service-checklists":{mobileChecklist},
  "@/lib/mobile-experience":{equipmentInspection:()=>[]},
  "@/lib/mobile-field-presentation":{fieldDateTime,hasFieldDraftChanges},
  "@/lib/mobile-report-details":{fieldMeasurements:[],reportTemplates:[]},
 };
 const component=Object.fromEntries(["FieldServicePicker","FieldPhotoComparison","LocalFieldAssistant","FieldPhotoCollection","FieldAttendanceControls","FieldOrderTools","FieldEquipmentRegistration","FieldEquipmentLookup"].map(name=>[name,()=>null]));
 const module={exports:{}};
 runInNewContext(output,{exports:module.exports,module,require:name=>{
  if(name==="react"||name==="react/jsx-runtime"||name==="lucide-react")return require(name);
  if(name.endsWith(".module.css"))return {__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})};
  return named[name]||component;
 }});
 const order={id:"OS-demo",service:"Instalação",equipmentIds:[],equipmentOptions:[],evidence:{}};
 const render=(checkInAt,extra={},viewProps={})=>renderToStaticMarkup(React.createElement(module.exports.FieldOrderEditor,{order:{...order,checkInAt,...extra},scope:"fixture",requiresJourney:true,canApprove:false,onSaved:async()=>{},...viewProps}));
 const first=render(undefined);
 assert.match(first,/<section class="osStepPanel" aria-label="Chegada">/);
 assert.match(first,/<section hidden="" class="osStepPanel" aria-label="Execução">/);
 assert.equal((first.match(/>Registrar check-in<\/button>/g)||[]).length,1);
 assert.match(first,/<button id="field-OS-demo-checkin"[^>]*>Registrar check-in<\/button>/);
 const begun=render("2026-11-26T19:00:00Z");
 assert.match(begun,/<section class="osStepPanel" aria-label="Execução">/);
 assert.match(begun,/<section hidden="" class="osStepPanel" aria-label="Conclusão">/);
 assert.match(begun,/>Registrar execução<\/button>/);
 assert.match(begun,/Registrado • 26\/11\/2026,? 16:00/);
 assert.doesNotMatch(begun,/2026-11-26T19:00:00Z/);
 const primaryBar = html => html.match(/aria-label="Próxima ação da OS">([\s\S]*?)<\/div>/)?.[1] || "";
 for(const view of [first,begun,render("2026-11-26T19:00:00Z",{},{"initialStep":"conclusao"})]) {
  assert.equal((primaryBar(view).match(/<button /g)||[]).length,1);
 }
 assert.match(first,/disabled="">2\. Execução/);
 assert.match(primaryBar(render("2026-11-26T19:00:00Z",{},{"initialStep":"conclusao"})),/>Concluir<\/button>/);
 const offline=render("2026-11-26T19:00:00Z",{},{online:false});
 assert.match(offline,/<p class="osNextHint">Sem conexão: o rascunho fica no aparelho.<\/p>/);
 assert.doesNotMatch(primaryBar(offline),/Sem conexão/);
 assert.match(primaryBar(offline),/>Registrar execução<\/button>/);
 assert.match(primaryBar(render(undefined,{},{initialStep:"conclusao"})),/>Ir para check-in<\/button>/);
});
