import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {parseCommunicationReview,communicationReviewDraft} from "../lib/automation-relationship-insights.ts";
const fixture={sourceId:"OS-1",customerId:"client-1",purpose:"feedback",channel:"whatsapp",confirmed:true};
test("requires explicit human confirmation and rejects unknown purpose/channel/extra data",()=>{
 assert.equal(parseCommunicationReview(fixture).purpose,"feedback");
 for(const p of [{confirmed:false},{sourceId:""},{customerId:""},{purpose:"marketing"},{channel:["email"]},{phone:"extra"}])assert.throws(()=>parseCommunicationReview({...fixture,...p}));
});
test("channel-specific previews, recovery avoids promises and feedback uses 1–5",()=>{
 assert.match(communicationReviewDraft("feedback","whatsapp").message,/1 a 5/);
 assert.ok(communicationReviewDraft("recovery","email").subject);
 assert.match(communicationReviewDraft("recovery","phone").message,/Roteiro de ligação/);
 assert.doesNotMatch(communicationReviewDraft("recovery","whatsapp").message,/reembolso|desconto|garantia de/);
});
test("insights route uses scoped actual feedback and never sends",()=>{
 const s=readFileSync(new URL("../app/api/automation/lifecycle/insights/route.ts",import.meta.url),"utf8");
 assert.match(s,/validateCompanyAccess\(company\)/);assert.match(s,/f.company_id=\$1/);assert.match(s,/created_at<=now\(\)/);assert.match(s,/NOT coalesce\(v.contact_paused,false\)/);assert.match(s,/c.customer_id=\$4/);assert.match(s,/sent:false/);assert.doesNotMatch(s,/INSERT INTO|dispatchEvolutionJob|submitCloudMarketingTemplate/);
});
