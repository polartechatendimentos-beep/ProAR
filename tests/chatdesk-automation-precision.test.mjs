import assert from "node:assert/strict";
import {test} from "node:test";
import {chatAutomationKeywordMatches,matchChatAutomation,validateChatAutomationFlows} from "../lib/chatdesk-local.ts";
const base={id:"a",name:"Equipamentos",enabled:true,keywords:["ar"],matchMode:"any",sector:"Todos",response:"Informe o equipamento."};
test("compatibilidade legada e palavras inteiras",()=>{
 assert.equal(matchChatAutomation([base],"carro","Geral")?.id,"a");
 const [words]=validateChatAutomationFlows([{...base,matchStrategy:"words"}]);
 assert.equal(matchChatAutomation([words],"carro","Geral"),null);
 assert.equal(matchChatAutomation([words],"AR!","Geral")?.id,"a");
 assert.equal(chatAutomationKeywordMatches("Preciso de ar-condicionado!","ar condicionado","words"),true);
 assert.equal(chatAutomationKeywordMatches("Quero instalação","INSTALACAO","words"),true);
 assert.equal(chatAutomationKeywordMatches("alarme","ar","words"),false);
});
test("mensagem exata normaliza espaços, caixa e acentos",()=>{
 const [exact]=validateChatAutomationFlows([{...base,keywords:["segunda via"],matchStrategy:"exact"}]);
 assert.equal(matchChatAutomation([exact],"  SEGUNDA   VÍA  ","Geral")?.id,"a");
 assert.equal(matchChatAutomation([exact],"quero segunda via","Geral"),null);
 assert.equal(matchChatAutomation([exact],"segunda via!","Geral"),null);
 assert.equal(matchChatAutomation([{...exact,excludeKeywords:["via"]}],"segunda via","Geral"),null);
 assert.throws(()=>validateChatAutomationFlows([{...base,matchStrategy:"invalid"}]));
 assert.throws(()=>validateChatAutomationFlows([{...base,matchStrategy:"exact",matchMode:"all",keywords:["um","dois"]}]));
 assert.throws(()=>validateChatAutomationFlows([{...base,matchStrategy:"words",keywords:["!!"]}]));
});
