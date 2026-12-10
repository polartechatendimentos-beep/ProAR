import assert from "node:assert/strict";
import {test} from "node:test";
import {automationExpectation,diagnoseAutomationRules,simulateAutomationBatch,exportAutomationRules,prepareAutomationImport} from "../lib/chatdesk-automation-quality.ts";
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
 assert.throws(()=>prepareAutomationImport(JSON.stringify({format:"proar-chat-rules",version:3,flows:[base]}),[],()=> "new"));
 assert.throws(()=>prepareAutomationImport(JSON.stringify({format:"proar-chat-rules",version:1,flows:[{...base,keywords:[12]}]}),[],()=> "new"));
 assert.throws(()=>prepareAutomationImport(raw,Array(49).fill(base),()=> "new"));
});

test("expectativas verificam o ID da regra, não o título",()=>{
 const result=simulateAutomationBatch([base,second],"instalação\ncancelar instalação\noutro assunto","Geral");
 assert.equal(automationExpectation(result[0].winnerId,"flow:a"),"passed");
 assert.equal(automationExpectation(result[1].winnerId,"flow:a"),"failed");
 assert.equal(automationExpectation(result[2].winnerId,"none"),"passed");
 assert.equal(automationExpectation(result[2].winnerId,"flow:a"),"failed");
 assert.equal(automationExpectation(null,"flow:null"),"failed");
 assert.equal(automationExpectation(result[0].winnerId,undefined),"unconfigured");
});
test("backup v1 continua aceito; estratégia v2 é preservada",()=>{
 const legacy=JSON.stringify({format:"proar-chat-rules",version:1,flows:[base]});
 assert.equal(prepareAutomationImport(legacy,[],()=> "copy")[0].matchStrategy,undefined);
 const current=exportAutomationRules([{...base,matchStrategy:"words"}]);
 assert.equal(JSON.parse(current).version,2);
 assert.equal(prepareAutomationImport(current,[],()=> "copy")[0].matchStrategy,"words");
 assert.throws(()=>prepareAutomationImport(JSON.stringify({format:"proar-chat-rules",version:1,flows:[{...base,matchStrategy:"exact"}]}),[],()=> "copy"));
 assert.equal(diagnoseAutomationRules([{...base,keywords:["ar"],matchStrategy:"words"}],"carro","Geral")[0].hits.length,0);
});
