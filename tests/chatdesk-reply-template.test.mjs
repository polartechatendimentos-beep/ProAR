import {test} from "node:test";
import assert from "node:assert/strict";
import {fillReplyTemplate, missingReplyFields, formatOutgoingReply, quickReplyExcerpt, clarificationQuestion} from "../lib/chatdesk-composer.ts";
import {applyChatCommand, chatSignature} from "../lib/chatdesk-local.ts";

test("preenche somente os dados disponíveis e preserva colchetes comuns",()=>{
  const text=fillReplyTemplate("Olá [Nome], OS [OS] em [unidade]. [observação]",{name:"Ana",orderId:"OS-7"});
  assert.equal(text,"Olá Ana, OS OS-7 em [unidade]. [observação]");
  assert.deepEqual(missingReplyFields(text),["unidade"]);
});
test("texto da prévia coincide com o comando de envio e nota interna aceita marcações",()=>{
  const actor={username:"ana",displayName:"Ana",role:"Atendente",sectors:["Geral"],writeSectors:["Geral"],admin:false,canWrite:true};
  const chat={companyId:"A",phone:"5517999990000",sector:"Geral",assignee:"",messages:[],requests:[]};
  const command={requestId:"00000000-0000-4000-8000-000000000001",action:"send",text:" Olá, Ana. "};
  const now="2026-12-08T06:00:00Z";
  assert.equal(applyChatCommand(chat,actor,command,now).chat.messages[0].text,formatOutgoingReply(chatSignature(actor),command.text));
  assert.throws(()=>applyChatCommand(chat,actor,{...command,text:"Olá [cliente]"},now),/campos do modelo/);
  assert.throws(()=>applyChatCommand(chat,{...actor,writeSectors:[]},command,now),/Acesso negado/);
  assert.equal(applyChatCommand(chat,actor,{...command,action:"note",text:"[cliente]"},now).chat.messages[0].text,"[cliente]");
});

test("copiar trecho inteiro ou parcial preserva campos que o envio ainda precisa validar",()=>{
  const text="Recebi. A visita custa [valor da visita], com [condições da visita].";
  const start=text.indexOf("valor");
  const end=text.indexOf("visita",start);
  assert.equal(quickReplyExcerpt(text,0,7),"Recebi.");
  assert.equal(quickReplyExcerpt(text,start,end),"[valor da visita]");
  assert.equal(quickReplyExcerpt(text,-1,5),"");
  assert.equal(quickReplyExcerpt(text,3,3),"");
  assert.deepEqual(missingReplyFields(fillReplyTemplate(text,{})),["valor da visita","condições da visita"]);
  const actor={username:"ana",displayName:"Ana",role:"Atendente",sectors:["Geral"],writeSectors:["Geral"],admin:false,canWrite:true};
  const chat={companyId:"A",phone:"5517999990000",sector:"Geral",assignee:"",messages:[],requests:[]};
  const command={requestId:"00000000-0000-4000-8000-000000000001",action:"send",text};
  const now="2026-12-08T06:00:00Z";
  assert.throws(()=>applyChatCommand(chat,actor,command,now),/campos do modelo/);
  const filled=text.replace("[valor da visita]","R$ 80").replace("[condições da visita]","pagamento na visita");
  assert.match(applyChatCommand(chat,actor,{...command,text:filled},now).chat.messages[0].text,/R\$ 80/);
});
test("pergunta de esclarecimento usa apenas a primeira pendência reconhecida",()=>{
  assert.equal(clarificationQuestion(["incerta","bairro","capacidade em BTUs"]),"Pode informar qual é o bairro do atendimento?");
  assert.equal(clarificationQuestion(["toString","incerta"]),"");
  assert.equal(clarificationQuestion(),"");
});
