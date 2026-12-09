import assert from "node:assert/strict";
import {test} from "node:test";
import {diagnoseAutomationRules,simulateAutomationBatch,exportAutomationRules,prepareAutomationImport} from "../lib/chatdesk-automation-quality.ts";
const base={id:"a",name:"Instalação",enabled:true,keywords:["instalação"],matchMode:"any",sector:"Todos",response:"Informe o equipamento.",targetSector:"Comercial",excludeKeywords:["cancelar"]};
const second={...base,id:"b",name:"Cancelamento",keywords:["cancelar"],excludeKeywords:[],targetSector:"Geral"};
test("diagnóstico respeita exclusão, prioridade, setor e pausa",()=>{
 const f=[base,{...base,id:"other"},second,{...base,id:"paused",enabled:false},{...base,id:"sector",sector:"PMOC"}];
 const trace=diagnoseAutomationRules(f,"INSTALACAO","Geral");
 assert.deepEqual(trace.map(x=>x.reason),["Primeira regra compatível","Outra regra tem prioridade","Condição não atendida","Pausado","Setor diferente"]);
 assert.equal(diagnoseAutomationRules(f,"cancelar instalação","Geral")[0].reason,"Expressão de exclusão");
 assert.equal(simulateAutomationBatch(f,"instalação\ncancelar instalação","Geral")[1].winner,"Cancelamento");
 assert.equal(simulateAutomationBatch([{...base,enabled:false}],"instalação","Geral",true)[0].winner,"Instalação");
 assert.throws(()=>simulateAutomationBatch(f,Array(21).fill("oi").join("\n"),"Geral"));
});
test("backup é aditivo, validado e sempre pausado",()=>{
 const raw=exportAutomationRules([base,second]);
 let i=0;const added=prepareAutomationImport(raw,[base],()=> "copy"+(++i));
 assert.deepEqual(added.map(x=>[x.id,x.enabled]),[["copy1",false],["copy2",false]]);
 assert.equal(base.enabled,true);
 assert.throws(()=>prepareAutomationImport(raw,[base],()=> "a"));
 assert.throws(()=>prepareAutomationImport(JSON.stringify({format:"proar-chat-rules",version:2,flows:[base]}),[],()=> "new"));
 assert.throws(()=>prepareAutomationImport(JSON.stringify({format:"proar-chat-rules",version:1,flows:[{...base,keywords:[12]}]}),[],()=> "new"));
 assert.throws(()=>prepareAutomationImport(raw,Array(49).fill(base),()=> "new"));
});
