import assert from "node:assert/strict";
import {test} from "node:test";
import {CONSENT_PHRASE,grantMarketingConsent,revokeMarketingConsent,marketingConsentCandidates} from "../lib/chatdesk-marketing-consent.ts";
import {broadcastAudiencePreview} from "../lib/chatdesk-broadcast-draft.ts";
const at="2026-12-09T12:00:00Z",later="2026-12-09T13:00:00Z";
const base={companyId:"a",phone:"5517990000001",revision:1,optOut:false,botPaused:true,messages:[{id:"yes",direction:"in",text:CONSENT_PHRASE,at:"2026-12-09T11:00:00Z"},{id:"no",direction:"in",text:"Não "+CONSENT_PHRASE,at:"2026-12-09T10:59:00Z"},{id:"out",direction:"out",text:CONSENT_PHRASE,at:"2026-12-09T11:02:00Z"}]};
test("only explicit inbound evidence qualifies, never a normal conversation or operator message",()=>{
 assert.deepEqual(marketingConsentCandidates(base,Date.parse(at)).map(x=>x.id),["yes"]);
 const granted=grantMarketingConsent(base,"yes","admin",at);
 assert.equal(granted.marketingConsent.status,"granted");
 assert.equal(granted.botPaused,true);assert.equal(granted.optOut,false);
 assert.equal(granted.marketingConsentHistory[0].sourceMessageId,"yes");
 assert.equal(base.marketingConsent,undefined);
 assert.equal(grantMarketingConsent(granted,"yes","admin",later),null);
 assert.throws(()=>grantMarketingConsent(base,"no","admin",at));
 assert.throws(()=>grantMarketingConsent({...base,optOut:true},"yes","admin",at));
 assert.equal(broadcastAudiencePreview("a",[granted],Date.parse(at),true).eligible,1);
});
test("revocation survives resumption of transactional chat and invalidates old evidence",()=>{
 const granted=grantMarketingConsent(base,"yes","admin",at);
 const revoked=revokeMarketingConsent(granted,"local-assistant",later,"customer_optout",{id:"stop",at:later});
 assert.equal(revoked.marketingConsent.status,"revoked");
 assert.equal(broadcastAudiencePreview("a",[{...revoked,optOut:false}],Date.parse(later),true).eligible,0);
 assert.throws(()=>grantMarketingConsent(revoked,"yes","admin",later));
 const newAt="2026-12-09T14:00:00Z",newMessage={id:"yes2",direction:"in",text:CONSENT_PHRASE,at:"2026-12-09T13:30:00Z"};
 assert.equal(grantMarketingConsent({...revoked,messages:[...revoked.messages,newMessage]},"yes2","admin",newAt).marketingConsent.status,"granted");
});

test("a later historical refusal invalidates earlier authorization evidence even after reopening",()=>{
 const laterRefusal={id:"refusal",direction:"in",text:"Não aceito receber ofertas e promoções pelo WhatsApp",at:"2026-12-09T11:30:00Z"};
 assert.deepEqual(marketingConsentCandidates({...base,messages:[...base.messages,laterRefusal]},Date.parse(at)),[]);
 const stop={...laterRefusal,text:"PARAR"};
 assert.deepEqual(marketingConsentCandidates({...base,messages:[...base.messages,stop]},Date.parse(at)),[]);
});
