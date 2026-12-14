import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { automaticFieldEvidence, fieldOrderStepFor, fieldOrderSteps } from "../lib/mobile-order-steps.ts";
import { mobileChecklist } from "../lib/mobile-service-checklists.ts";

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

test("editor oferece check-in no topo e na ação principal com a mesma proteção de envio, etapas ocultáveis e confirmação real da conclusão",()=>{
 const source=readFileSync(new URL("../components/FieldOrderEditor.tsx",import.meta.url),"utf8");
 for(const id of fieldOrderSteps.map(step=>step.id))assert.ok(source.includes('hidden={step!=="'+id+'"||review}'));
 const top=source.indexOf('aria-label="Check-in e check-out do atendimento"');
 const nav=source.indexOf('aria-label="Etapas da ordem de serviço"');
 const primary=source.indexOf('aria-label="Próxima ação da OS"');
 assert.ok(top>=0&&top<nav&&nav<primary);
 assert.equal((source.slice(top,nav).match(/execute\("start"\)/g)||[]).length,1);
 assert.equal((source.slice(primary).match(/execute\("start"\)/g)||[]).length,1);
 assert.equal((source.match(/execute\("start"\)/g)||[]).length,2);
 assert.match(source.slice(top,nav),/onClick=\{openCheckOut\}/);
 assert.match(source,/async function execute\(action:"start"\|"save"\|"finish"\|"request-review"\)\{\s*if\(operationLock.current\|\|submissionRef.current\|\|confirmed\|\|mediaBusy\|\|!draftReady\|\|olderDraft\)return;/);
 assert.match(source,/operationLock.current=true;setBusy\(true\)/);
 assert.equal((source.match(/execute\("finish"\)/g)||[]).length,1);
 assert.equal((source.match(/execute\("save"\)/g)||[]).length,1);
 assert.match(source,/if\(action!=="start"&&!order\.checkInAt\)/);
 assert.match(source,/if\(!report\.trim\(\)\)\{jumpTo\("executedService"\);return;\}if\(!online\)\{changeStep\("conclusao"\);return;\}void execute\("save"\)/);
 assert.match(source,/sent\.command\.action==="save"\|\|sent\.command\.action==="request-review"\?"conclusao":undefined/);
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
  "@/lib/mobile-report-details":{fieldMeasurements:[],reportTemplates:[]},
 "@/lib/mobile-equipment-work":{equipmentWorkApplies:()=>false,equipmentWorkStatus:()=>[]},
 };
 const component=Object.fromEntries(["FieldServicePicker","FieldPhotoComparison","LocalFieldAssistant","FieldPhotoCollection","FieldEquipmentWork","FieldAttendanceControls","FieldOrderTools"].map(name=>[name,()=>null]));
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
 assert.equal((first.match(/>Iniciar<\/button>/g)||[]).length,1);
 assert.equal((first.match(/>Registrar check-in<\/button>/g)||[]).length,1);
 assert.match(first,/aria-label="Check-in e check-out do atendimento"/);
 assert.match(first,/disabled="">Preparar check-out<\/button>/);
 const begun=render("2026-11-26T19:00:00Z");
 assert.match(begun,/<section class="osStepPanel" aria-label="Execução">/);
 assert.match(begun,/<section hidden="" class="osStepPanel" aria-label="Conclusão">/);
 assert.match(begun,/>Registrar execução<\/button>/);
 const primaryBar = html => html.match(/aria-label="Próxima ação da OS">([\s\S]*?)<\/div>/)?.[1] || "";
 for(const view of [first,begun,render("2026-11-26T19:00:00Z",{},{"initialStep":"conclusao"})]) {
  assert.equal((primaryBar(view).match(/<button /g)||[]).length,1);
 }
 assert.match(first,/disabled="">2\. Execução/);
 assert.match(primaryBar(render("2026-11-26T19:00:00Z",{},{"initialStep":"conclusao"})),/>Concluir<\/button>/);
 assert.match(primaryBar(render("2026-11-26T19:00:00Z",{},{online:false})),/Sem conexão: continue com o rascunho/);
 assert.match(primaryBar(render(undefined,{},{initialStep:"conclusao"})),/>Iniciar<\/button>/);
});
