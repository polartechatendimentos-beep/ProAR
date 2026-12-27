import test from "node:test";
import assert from "node:assert/strict";
import {signMediaReview,verifyMediaReview,reserveMediaAnalysis} from "../lib/proar-media-review-proof.ts";
const now=Date.parse("2026-12-27T15:00:00Z"),secret="fixture-secret-only";
const proof={kind:"audio",actor:"fixture",settingsRevision:3,chatRevision:9,expiresAt:now+300000,draft:{companyId:"fixture",phone:"5517999990000",sourceId:"msg",origin:{channel:"principal",instance:"fixture",accountNumber:"551721222806"},at:new Date(now).toISOString(),text:"Relato fictício",status:"review_required",provider:"fixture"}};
test("media review proof binds actor, tenant, account, exact message and draft; expires after five minutes",()=>{
 const signature=signMediaReview(proof,secret);
 assert.equal(verifyMediaReview(proof,signature,secret,now),true);
 for(const changed of [{...proof,actor:"other"},{...proof,chatRevision:10},{...proof,draft:{...proof.draft,text:"alterado"}},{...proof,draft:{...proof.draft,origin:{...proof.draft.origin,accountNumber:"5517999991111"}}}])assert.equal(verifyMediaReview(changed,signature,secret,now),false);
 assert.equal(verifyMediaReview(proof,signature,secret,now+300000),false);
 assert.equal(verifyMediaReview(proof,"0".repeat(64),secret,now),false);
});

test("media analysis claim blocks duplicate cost and stores no transcript",()=>{
 const chat={companyId:"fixture",phone:"5517999990000",messages:[{id:"msg",direction:"in",mediaKind:"áudio",text:"",at:new Date(now).toISOString()}]};
 const first=reserveMediaAnalysis(chat,"msg","audio","claim","operator",now);
 assert.equal(first.messages[0].mediaAnalysis.id,"claim");assert.equal(chat.messages[0].mediaAnalysis,undefined);
 assert.ok(!JSON.stringify(first).includes("Relato fictício"));
 assert.equal(reserveMediaAnalysis(first,"msg","audio","other","other",now+599999),null);
 assert.ok(reserveMediaAnalysis(first,"msg","audio","other","other",now+600000));
});
