import test from "node:test";
import assert from "node:assert/strict";
import {openAiMediaFailure} from "../lib/proar-openai-media-failure.ts";
import {runMediaSmoke} from "../lib/proar-media-smoke.ts";
const response=(code,type)=>Response.json({error:{code,type,message:"private provider message not returned"}},{status:429});
test("429 distinguishes an explicit quota code from ordinary rate limits, with no raw error disclosure",async()=>{
 assert.equal(await openAiMediaFailure(response("insufficient_quota","insufficient_quota")),"quota_exhausted");
 assert.equal(await openAiMediaFailure(response("rate_limit_exceeded","requests")),"rate_limited");
 assert.equal(await openAiMediaFailure(new Response("unknown",{status:429})),"rate_limited");
 assert.equal(await openAiMediaFailure(new Response("x".repeat(20000),{status:429})),"rate_limited");
 assert.equal(await openAiMediaFailure(new Response(null,{status:401})),"credential_unavailable");
});
test("audio and vision propagate only the safe quota classification",async()=>{
 const credential={apiKey:"test",source:"company"};
 for(const kind of ["audio","label","display"]){
  const r=await runMediaSmoke(kind,credential,async()=>response("insufficient_quota","insufficient_quota"));
  assert.deepEqual(r,{kind,status:"quota_exhausted",passed:false});
 }
});

test("explicit credit or spending limit codes are classified as quota, not transient rate limit",async()=>{
 for(const code of ["credit_balance_exhausted","organization_usage_limit_exceeded","organization_spend_limit_exceeded","project_spend_limit_exceeded","api_key_spend_limit_exceeded"]){
  assert.equal(await openAiMediaFailure(response(code,"billing_error")),"quota_exhausted");
 }
 assert.equal(await openAiMediaFailure(response("rate_limit_exceeded","tokens")),"rate_limited");
});
