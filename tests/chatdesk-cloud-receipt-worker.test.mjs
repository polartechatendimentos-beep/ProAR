import assert from "node:assert/strict";
import {test} from "node:test";
import {marketingContactKey} from "../lib/chatdesk-marketing-contact-key.ts";
import {verifyWebhookChallenge,applyMarketingReceipts} from "../lib/chatdesk-cloud-receipt-worker.ts";
import {initializeMarketingLedger,reserveMarketingAttempt,transitionMarketingAttempt} from "../lib/chatdesk-marketing-ledger.ts";
const at="2026-12-10T12:00:00Z",candidate={companyId:"a",contactKey:marketingContactKey("a","5517999990000"),consent:true,optOut:false},campaign={id:"a",status:"approved",check:{status:"checked",eligible:1,checkedAt:at}};
test("challenge requires exact token and subscribe mode",()=>{
 const p=new URLSearchParams({"hub.mode":"subscribe","hub.verify_token":"fixture","hub.challenge":"123"});
 assert.equal(verifyWebhookChallenge(p,"fixture"),"123");assert.equal(verifyWebhookChallenge(p,"wrong"),null);assert.equal(verifyWebhookChallenge(p,""),null);
});
test("receipts reconcile existing provider IDs with optimistic retry and no regression",async()=>{
 let state=reserveMarketingAttempt(initializeMarketingLedger("a",candidate.contactKey,{verifiedAt:at,reference:"fixture",actor:"test"}),campaign,candidate,"job",at);
 state=transitionMarketingAttempt(state,"job",{status:"started"},at);
 state=transitionMarketingAttempt(state,"job",{status:"accepted",providerMessageId:"wamid.fixture=="},at);
 let commits=0;const deps={now:()=>at,read:async()=>state,commit:async(phone,p,n)=>{if(++commits===1)return "conflict";state=n;return "saved";}};
 const receipt={phone:"5517999990000",id:"wamid.fixture==",status:"read",at};
 assert.equal((await applyMarketingReceipts("a",[receipt],deps)).updated,1);assert.equal(state.attempts[0].status,"read");
 assert.equal((await applyMarketingReceipts("a",[{...receipt,status:"delivered"},{...receipt,id:"unknown"}],deps)).ignored,2);assert.equal(commits,2);
 await assert.rejects(applyMarketingReceipts("other",[receipt],deps));
 await assert.rejects(applyMarketingReceipts("a",[{...receipt,phone:"5517999990001"}],deps));
});
