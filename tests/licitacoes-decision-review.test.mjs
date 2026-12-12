import test from "node:test";
import assert from "node:assert/strict";
import {emptyReviews,evaluateDecision,financialScenario,DECISION_AXES} from "../lib/procurement/decision-review.ts";
test("unknown criteria never yield a complete compatibility score",()=>{
 const reviews=emptyReviews();
 assert.equal(evaluateDecision(reviews).score,null);
 reviews.technical={status:"adequate",note:"Conferido"};
 assert.equal(evaluateDecision(reviews).coverage,30);
 reviews.documents={status:"blocking",note:"Certidão vencida"};
 assert.equal(evaluateDecision(reviews).decision,"Impedimento identificado");
 for(const axis of DECISION_AXES)reviews[axis.id]={status:"adequate",note:"Evidência conferida"};
 assert.equal(evaluateDecision(reviews).score,100);
 reviews.financial={status:"attention",note:"Margem abaixo da meta"};
 assert.equal(evaluateDecision(reviews).score,92.5);
 reviews.logistics={status:"adequate",note:""};
 assert.equal(evaluateDecision(reviews).score,null);
});
test("financial scenario distinguishes margin and working capital",()=>{
 const result=financialScenario({revenue:"100000",cost:"70000",tax:"10",targetMargin:"15",workingCapital:"25000",availableCapital:"15000"});
 assert.equal(result.net,20000);
 assert.equal(result.margin,20);
 assert.equal(result.capitalGap,10000);
 assert.equal(result.belowTarget,false);
 assert.ok(Math.abs(result.minimumRevenue-93333.33333333333)<0.01);
 assert.equal(financialScenario({revenue:"0",cost:"1",tax:"0",targetMargin:"0",workingCapital:"0",availableCapital:"0"}),null);
});
