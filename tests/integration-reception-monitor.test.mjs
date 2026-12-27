import test from "node:test";
import assert from "node:assert/strict";
import {verifiedInboundEvidence,webhookEvidence,markDuplicateOwners,mailboxReceptionSignal,monitorCheckState,monitorCheckLabel} from "../lib/integration-reception-monitor.ts";
const checkedAt="2026-12-24T15:00:00Z",origin={channel:"2",instance:"inst",accountNumber:"5517999999999"};
test("only inbound traffic proven by exact company, channel, instance and current owner counts",()=>{
 const msg={direction:"in",at:"2026-12-24T14:00:00Z",origin};
 const chat={companyId:"co",channelId:"2",messages:[msg,{...msg,origin:undefined},{...msg,origin:{...origin,accountNumber:"5517888888888"}},{...msg,at:"2027-01-01T00:00:00Z"},{...msg,direction:"out"}]};
 assert.deepEqual(verifiedInboundEvidence([chat,{...chat,companyId:"other"},{...chat,channelId:"3"}],"co","2","inst",origin.accountNumber,checkedAt),{lastInbound:"2026-12-24T14:00:00.000Z",unverifiedCount:2});
 assert.equal(verifiedInboundEvidence([chat],"co","2","inst",undefined,checkedAt).lastInbound,null);
});
test("webhook must match exact token, URL, and receipt events; absent provider evidence is unknown",()=>{
 const expected={url:"https://example.com",token:"test"};
 const hook={enabled:true,url:expected.url,headers:{"x-proar-webhook-secret":"test"},events:["MESSAGES_UPSERT","MESSAGES_UPDATE"],byEvents:false};
 assert.equal(webhookEvidence({webhook:hook},expected),"configured");
 assert.equal(webhookEvidence({...hook,events:["MESSAGES_UPSERT"]},expected),"needs_setup");
 assert.equal(webhookEvidence(null,expected),"unknown");
});
test("duplicate owner clears attribution; distinct owners remain intact",()=>{
 const row={channel:"principal",accountNumber:origin.accountNumber,lastInbound:checkedAt,queueChecked:true};
 const rows=markDuplicateOwners([row,{...row,channel:"2"},{...row,channel:"3",accountNumber:"5517888888888"}]);
 assert.equal(rows[0].conflict,true);assert.equal(rows[1].lastInbound,null);assert.equal(rows[2].accountNumber,"5517888888888");
});
test("IMAP unavailable is unknown, empty or old mail is not proven outage",()=>{
 const row={id:"1",address:"mail@example.com",status:"verified",checkedAt,lastInbound:null};
 assert.equal(mailboxReceptionSignal(row).tone,"warning");assert.match(mailboxReceptionSignal(row).detail,/não comprova falha/);
 assert.match(mailboxReceptionSignal({...row,status:"unavailable"}).detail,/causa não está confirmada/);
 assert.equal(mailboxReceptionSignal({...row,lastInbound:"2026-12-24T14:00:00Z"}).tone,"info");
});

test("monitor separates transport timeout, restricted profile, and wrong tenant from provider outage",()=>{
 assert.equal(monitorCheckState(200,true),"verified");
 assert.equal(monitorCheckState(200,false),"invalid_scope");
 assert.equal(monitorCheckState(403,false),"restricted");
 assert.equal(monitorCheckState(503,false),"unavailable");
 assert.equal(monitorCheckState(null,false,true),"timeout");
 assert.match(monitorCheckLabel("timeout"),/não confirma falha/);
 assert.match(monitorCheckLabel("invalid_scope"),/dados descartados/);
});
