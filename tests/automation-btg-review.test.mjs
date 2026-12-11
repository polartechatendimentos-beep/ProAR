import assert from "node:assert/strict";
import test from "node:test";
import {classifyBtgReview,summarizeBtgReview} from "../lib/automation-btg-review.ts";
test("webhook e falhas de consulta não confirmam recebimento",()=>{
 for(const status of ["active","creating"]){
  assert.equal(classifyBtgReview({status}),"pending");
  assert.equal(classifyBtgReview({status,lastWebhook:"instant-collection.paid"}),"review");
  assert.equal(classifyBtgReview({status,lastWebhook:"instant-collection.unlinked"}),"review");
  assert.equal(classifyBtgReview({status,pollFailures:1}),"review");
  assert.equal(classifyBtgReview({status,pollResult:"error"}),"review");
 }
 for(const status of ["uncertain","review","unknown"])assert.equal(classifyBtgReview({status}),"review");
});
test("pagamento de teste exige EndToEnd válido; vínculo distingue candidato à simulação",()=>{
 assert.equal(classifyBtgReview({status:"paid",titleId:"F1"}),"review");
 assert.equal(classifyBtgReview({status:"paid",endToEnd:"bad",titleId:"F1"}),"review");
 assert.equal(classifyBtgReview({status:"paid",endToEnd:"QA-END-TO-END"}),"confirmed");
 assert.equal(classifyBtgReview({status:"paid",endToEnd:"QA-END-TO-END",titleId:"F1"}),"linked");
});
test("resumo agrupa cada registro uma única vez sem alterar a entrada",()=>{
 const charges=[{status:"active"},{status:"active",lastWebhook:"instant-collection.paid"},{status:"paid",endToEnd:"QA-END-TO-END"},{status:"paid",endToEnd:"QA-OTHER-END",titleId:"F1"}];
 const before=structuredClone(charges);
 assert.deepEqual(summarizeBtgReview(charges),{review:1,pending:1,confirmed:1,linked:1});
 assert.deepEqual(charges,before);
 assert.deepEqual(summarizeBtgReview([]),{review:0,pending:0,confirmed:0,linked:0});
});
