import test from "node:test";
import assert from "node:assert/strict";
import {completionEvidenceHash,requestCompletionReview,decideCompletionReview,assertCompletionReview} from "../lib/mobile-completion-review.ts";
import {queueOrderSubmission,orderSubmissionConfirmed} from "../lib/mobile-order-submission.ts";
const now="2026-12-13T12:00:00Z",order={id:"O1",status:"Em andamento",employeeId:"E",checkInAt:now,diagnosis:"Relato",executedService:"Registro",mobileChecklist:{a:true,b:true},photos:{before:["a"],after:["b"]},fieldCompletionReviewRequired:true};
test("revisão independente protege evidências e não confunde aprovação com conclusão",()=>{
 const pending={...order,fieldCompletionReview:requestCompletionReview(order,"autor",now)};
 assert.throws(()=>assertCompletionReview(pending,pending));
 assert.throws(()=>decideCompletionReview(pending,"AUTOR",true,"Conferência documental",now));
 assert.throws(()=>decideCompletionReview({...pending,executedService:"Alterado"},"supervisor",true,"Conferência documental",now));
 const accepted={...pending,fieldCompletionReview:decideCompletionReview(pending,"supervisor",true,"Conferência documental",now)};
 assert.doesNotThrow(()=>assertCompletionReview(accepted,{...accepted,status:"Concluída",checkOutAt:now,fieldVersion:3}));
 assert.throws(()=>assertCompletionReview(accepted,{...accepted,executedService:"Alterado"}));
 assert.equal(completionEvidenceHash(order),completionEvidenceHash({...order,mobileChecklist:{b:true,a:true}}));
});
test("revisão devolvida bloqueia conclusão; fluxo não marcado permanece compatível",()=>{
 const pending={...order,fieldCompletionReview:requestCompletionReview(order,"autor",now)};
 const returned={...pending,fieldCompletionReview:decideCompletionReview(pending,"supervisor",false,"Revisar o atendimento",now)};
 assert.throws(()=>assertCompletionReview(returned,returned));
 assert.doesNotThrow(()=>assertCompletionReview({id:"O2"},{id:"O2"}));
});
test("envio offline de revisão exige recibo específico, não recibo genérico",()=>{
 const pending=queueOrderSubmission({requestId:"req-123456",action:"request-review",orderId:"O1",expectedVersion:1},1);
 assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:"O1"}),false);
 assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:"O1",reviewStatus:"pending"}),true);
 assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:"O2",reviewStatus:"pending"}),false);
});

test("mover foto para armazenamento privado preserva a revisão; trocar o conteúdo invalida",async()=>{
 const {createHash}=await import("node:crypto");
 const png="data:image/png;base64,AAAA", sha=createHash("sha256").update(Buffer.from("AAAA","base64")).digest("hex");
 const snapshot={...order,photos:{before:[png],after:[]}};
 assert.equal(completionEvidenceHash(snapshot),completionEvidenceHash({...snapshot,photos:{before:[`/api/os-media/${sha}.png`],after:[]}}));
 assert.notEqual(completionEvidenceHash(snapshot),completionEvidenceHash({...snapshot,photos:{before:["data:image/png;base64,AAAB"],after:[]}}));
});
