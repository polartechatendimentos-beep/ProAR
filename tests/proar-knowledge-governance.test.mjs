import test from "node:test";
import assert from "node:assert/strict";
import {mergeKnowledgeReview,knowledgeReadiness} from "../lib/proar-knowledge-governance.ts";
import {learnedFaqReply,faqReviewFresh} from "../lib/proar-attendance-learning.ts";
import {iaQuality} from "../lib/proar-ia-quality.ts";
const now=new Date("2026-12-27T15:00:00Z"),row={id:"faq-1",topic:"Serviços",question:"Vocês fazem PMOC?",answer:"Realizamos acompanhamento de PMOC.",enabled:true};
test("server review binds content version, expires, and ignores caller metadata",()=>{
 const result=mergeKnowledgeReview([],[{...row,review:{version:99,reviewedBy:"forged",reviewedAt:now.toISOString(),fingerprint:"00000000"}}],[],[],"admin",now);
 const approved=result.rows[0];assert.equal(approved.review.version,1);assert.equal(approved.review.reviewedBy,"admin");assert.equal(result.history[0].action,"added");
 assert.ok(faqReviewFresh(approved,now.getTime()));assert.equal(learnedFaqReply([approved],row.question,true,now.getTime()).reply,row.answer);
 assert.equal(learnedFaqReply([approved],row.question,true,now.getTime()+91*86400000),null);
 assert.equal(learnedFaqReply([{...approved,answer:"Realizamos outros serviços."}],row.question,true,now.getTime()),null);
 const re=mergeKnowledgeReview([approved],[approved],result.history,["faq-1"],"admin2",new Date(now.getTime()+91*86400000));assert.equal(re.rows[0].review.version,2);assert.equal(re.history.at(-1).action,"reconfirmed");
 const legacy=mergeKnowledgeReview([row],[row],[],[],"admin",now);assert.equal(legacy.rows[0].review,undefined);assert.equal(learnedFaqReply(legacy.rows,row.question,true,now.getTime()),null);
 assert.equal(knowledgeReadiness({learnedFaqs:[approved],catalog:["Teste"]},{moduleRecords:{Serviços:[{id:"S1",name:"Teste",status:"Ativo"}]}},["S2"],now).staleServices,1);
});
test("repeated literal question and explicit unresolved reply are measured independently, no raw text",()=>{
 const at=now.toISOString(),origin={channel:"principal",accountNumber:"551721222806",instance:"fixture"},inbound={id:"m1",direction:"in",text:"Qual o valor da instalação?",origin,at},answer={id:"local:m1",direction:"out",actor:"local-assistant",status:"accepted",providerMessageId:"sent",deliveryStatus:"delivered",text:"Confira o cadastro",origin,at};
 const chat={companyId:"fixture",phone:"5517999990000",messages:[inbound,answer,{...inbound,id:"m2"}],optOut:false};
 assert.deepEqual(iaQuality("fixture",[chat],1,now),{eligible:1,repeated:1,explicitUnresolved:0});
 const changed={...chat,messages:[inbound,answer,{...inbound,id:"m2",text:"Não resolveu"}]};
 assert.equal(iaQuality("fixture",[changed],1,now).explicitUnresolved,1);
 assert.equal(iaQuality("fixture",[{...changed,messages:[inbound,{...answer,deliveryStatus:"failed"},changed.messages[2]]}],1,now).eligible,0);
});
