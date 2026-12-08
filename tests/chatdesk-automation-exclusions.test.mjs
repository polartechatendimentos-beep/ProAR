import assert from "node:assert/strict";
import {test} from "node:test";
import {matchChatAutomation,validateChatAutomationFlows} from "../lib/chatdesk-local.ts";

const base={id:"installation",name:"Instalação",enabled:true,keywords:["instalação","orçamento"],matchMode:"any",sector:"Todos",response:"Informe o equipamento.",targetSector:"Comercial",targetStage:"Aguardando cliente"};
test("regras anteriores continuam compatíveis",()=>{
 const [flow]=validateChatAutomationFlows([base]);
 assert.equal(matchChatAutomation([flow],"Quero INSTALACAO","Geral")?.id,base.id);
 assert.equal(matchChatAutomation([{...flow,enabled:false}],"instalação","Geral"),null);
});
test("exclusão tem precedência e permite próxima regra",()=>{
 const [first,second]=validateChatAutomationFlows([{...base,excludeKeywords:["cancelar","NÃO QUERO"]},{...base,id:"fallback",name:"Cancelamento",keywords:["cancelar"]}]);
 assert.deepEqual(first.excludeKeywords,["cancelar","NÃO QUERO"]);
 assert.equal(matchChatAutomation([first,second],"Quero cancelar a instalação","Geral")?.id,"fallback");
 assert.equal(matchChatAutomation([first],"NAO QUERO instalação","Geral"),null);
 assert.equal(matchChatAutomation([first],"instalação","Geral")?.id,first.id);
});
test("setor, modo todas e prioridade permanecem válidos",()=>{
 const [first,second]=validateChatAutomationFlows([{...base,matchMode:"all",sector:"Comercial"},{...base,id:"second"}]);
 assert.equal(matchChatAutomation([first,second],"orçamento instalação","Comercial")?.id,first.id);
 assert.equal(matchChatAutomation([first,second],"orçamento instalação","Técnico")?.id,second.id);
 assert.equal(matchChatAutomation([first,second],"instalação","Comercial")?.id,second.id);
});
test("exclusões inválidas são rejeitadas",()=>{
 for(const excludeKeywords of ["cancelar",["x"],Array.from({length:21},(_,i)=>"termo"+i)])assert.throws(()=>validateChatAutomationFlows([{...base,excludeKeywords}]));
});
