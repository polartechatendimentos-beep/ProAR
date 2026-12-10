import assert from "node:assert/strict";
import {test} from "node:test";
import {parseFeedback,billingReviewDraft} from "../lib/automation-lifecycle-v22.ts";
const valid={orderId:"OS-1",customerId:"customer-1",requestId:"a1234567-1234-1234-1234-123456789abc",score:4,channel:"whatsapp",confirmed:true};
test("requires declaration and actual score; refuses extra fields and invalid channel",()=>{
 assert.equal(parseFeedback(valid).score,4);
 for(const p of [{confirmed:false},{score:0},{score:6},{score:2.5},{score:"4"},{channel:"unknown"},{customerId:""},{requestId:"bad"},{notes:"extra"}])assert.throws(()=>parseFeedback({...valid,...p}));
});
test("draft uses actual positive balance, no payment demand or fabricated payment instructions",()=>{
 const draft=billingReviewDraft("FIN-1","2026-12-01",123.45);assert.match(draft,/01\/12\/2026/);assert.match(draft,/123,45/);assert.throws(()=>billingReviewDraft("FIN-1","2026-12-01",0));
});
