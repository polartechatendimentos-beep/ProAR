import test from "node:test";
import assert from "node:assert/strict";
import {validateLearnedFaqs,learnedFaqReply,reviewableLearningExamples} from "../lib/proar-attendance-learning.ts";
import {companyProfileFaq,defaultChatCompanyProfile,validateChatCompanyProfile} from "../lib/chatdesk-company-profile.ts";
const row={id:"learn-1",topic:"Serviços",question:"Vocês fazem PMOC?",answer:"Realizamos elaboração e acompanhamento de PMOC.",enabled:true};
test("reviewed general knowledge responds only to the exact approved question, tenant profile, and enabled status",()=>{
 const profile=validateChatCompanyProfile({...defaultChatCompanyProfile(),learnedFaqs:[row]});
 assert.equal(companyProfileFaq(profile,"Voces fazem PMOC!")?.reply,row.answer);
 assert.equal(companyProfileFaq(profile,"Vocês fazem PMOC para minha clínica e quanto custa?"),null);
 assert.equal(companyProfileFaq(defaultChatCompanyProfile(),"Vocês fazem PMOC?"),null);
 assert.equal(learnedFaqReply([{...row,enabled:false}],row.question),null);
 assert.equal(learnedFaqReply([row],row.question)?.key,"aprendizado:learn-1");
});
test("profile's official known FAQ remains authoritative over revised dialogue",()=>{
 const question="Quais são os serviços?";
 const profile={...defaultChatCompanyProfile(),catalog:["Instalação"],learnedFaqs:[{...row,question,answer:"Realizamos outras soluções."}]};
 assert.match(companyProfileFaq(validateChatCompanyProfile(profile),question).reply,/Instalação/);
});
test("reject duplicates, individualized data, prices, diagnosis, guarantees and promises; drop original metadata",()=>{
 for(const answer of ["O CPF do cliente é 12345678910.","O preço é R$ 200.","O erro é uma falha do compressor.","Seu horário está reservado.","Garantimos a instalação.","Envie para cliente@example.com","Rua Particular, 123"]){
  assert.throws(()=>validateLearnedFaqs([{...row,answer}]),/informação geral/);
 }
 assert.throws(()=>validateLearnedFaqs([row,{...row,id:"new"}]),/inédita/);
 assert.throws(()=>validateLearnedFaqs([{...row,question:"Meu ar não gela"}]),/pergunta geral/);
 const [clean]=validateLearnedFaqs([{...row,customerPhone:"5517999999999",rawMessage:"dado individual"}]);
 assert.deepEqual(clean,row);
});
const account="551721222806",origin={channel:"principal",instance:"fixture",accountNumber:account};
const messages=[{id:"in",direction:"in",text:"Vocês fazem PMOC?",at:"2026-12-26T20:00:00Z",origin},{id:"out",direction:"out",actor:"operador",text:row.answer,status:"accepted",providerMessageId:"fixture-human",at:"2026-12-26T20:00:05Z",origin}];
test("only completed verified human replies can be reviewed; no copy into stored knowledge",()=>{
 const chat={stage:"Concluído",companyId:"tenant-a",messages,channelId:"principal",optOut:false};
 assert.equal(reviewableLearningExamples(chat,account).length,1);
 assert.equal(reviewableLearningExamples({...chat,stage:"Em atendimento"},account).length,0);
 assert.equal(reviewableLearningExamples({...chat,optOut:true},account).length,0);
 assert.equal(reviewableLearningExamples(chat,"5517999999999").length,0);
 for(const extra of [{actor:"local-assistant"},{status:"unknown"},{editedAt:"2026-12-26T20:00:06Z"},{deliveryStatus:"failed"},{replyToId:"different"},{origin:{...origin,instance:"other"}}]){
  assert.equal(reviewableLearningExamples({...chat,messages:[messages[0],{...messages[1],...extra}]},account).length,0);
 }
 assert.deepEqual(validateLearnedFaqs(undefined),[]);
});
