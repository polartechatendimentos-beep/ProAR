import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {acceptedVerifiedJob} from "../lib/proar-verified-job-acceptance.ts";
import {verifiedSenderSource} from "../lib/evolution-verified-sender.ts";
import {reconcileRelayHistory,releaseTechnicalOwner,closeUncertainTechnicalOwner} from "../lib/proar-technical-recovery.ts";
const now=Date.parse("2026-12-27T12:00:00Z"),at=new Date(now-2000).toISOString(),companyId="fixture",origin={channel:"2",instance:"fixture",accountNumber:"551721222806"},phone="5517999990000",text="Resposta fictícia",id="a".repeat(64),reference="ABCDEF123456";
const expect={companyId,sourceId:"technical-response:"+id,origin,phone,text,reservedAt:at};
const payload={companyId,sourceId:verifiedSenderSource(expect.sourceId,origin),recipient:"••••"+phone.slice(-4),fingerprint:createHash("sha256").update(JSON.stringify({to:phone,text})).digest("hex"),status:"accepted",providerMessageId:"synthetic",createdAt:new Date(now-1000).toISOString()};
test("job acceptance requires exact scoped ID, fingerprint, tenant, recipient, time and accepted provider ID",()=>{
 assert.equal(acceptedVerifiedJob(payload,expect,now),"synthetic");
 for(const diff of [{companyId:"other"},{sourceId:"different"},{recipient:"••••1234"},{fingerprint:"other"},{status:"unknown"},{providerMessageId:""},{createdAt:new Date(now-3000).toISOString()}])assert.equal(acceptedVerifiedJob({...payload,...diff},expect,now),null);
 assert.equal(acceptedVerifiedJob(payload,{...expect,origin:{...origin,channel:"3"}},now),null);
 assert.equal(acceptedVerifiedJob(payload,{...expect,text:"another"},now),null);
});
const pendingDispatch={requestId:id,text,sourceEventId:"draft",confirmationEventId:"confirm",expiresAt:now+60000};
const record={companyId,reference,botId:"local:in",state:{companyId,reference,connection:origin,customerPhone:phone,pendingDispatch}};
const row={id:"technical:"+id,actor:"technical-relay",direction:"out",text,origin,at,status:"unknown"};
const chat={companyId,phone,channelId:"2",botPaused:true,assignee:"",optOut:false,stage:"Em atendimento",messages:[row],technicalRelayOwner:{reference,botId:record.botId,handoffAt:at,expiresAt:now+60000},assistantHandoffAt:at};
test("unknown history recovers only exact accepted identifier; closure blocks draft and pending, stays paused",()=>{
 const proof=acceptedVerifiedJob(payload,expect,now),result=reconcileRelayHistory(chat,record,origin,proof,now);
 assert.equal(result.messages[0].status,"accepted");assert.equal(result.messages[0].providerMessageId,"synthetic");assert.equal(chat.messages[0].status,"unknown");
 assert.equal(reconcileRelayHistory(chat,record,{...origin,accountNumber:"5517999999999"},proof,now),null);
 assert.equal(releaseTechnicalOwner(chat,record,origin,"admin",now),null);
 const closed={...record,state:{...record.state,pendingDispatch:undefined}};
 assert.equal(releaseTechnicalOwner(chat,closed,origin,"admin",now),null);
 assert.equal(releaseTechnicalOwner(result,{...closed,state:{...closed.state,draft:{}}},origin,"admin",now),null);
 const release=releaseTechnicalOwner(result,closed,origin,"admin",now);assert.equal(release.botPaused,true);assert.equal(release.technicalRelayOwner,undefined);assert.equal(release.messages.at(-1).direction,"event");
});

test("admin may close expired uncertain relay without fabricating delivery, destroying pending evidence or reopening AI",()=>{
 const expired={...record,state:{...record.state,pendingDispatch:{...pendingDispatch,expiresAt:now-100}}},reason="Conferido no WhatsApp original";
 assert.equal(closeUncertainTechnicalOwner(chat,record,origin,"admin",reason,now),null);
 assert.equal(closeUncertainTechnicalOwner(chat,expired,origin,"admin","curto",now),null);
 assert.equal(closeUncertainTechnicalOwner({...chat,messages:[{...row,status:"processing"}]},expired,origin,"admin",reason,now),null);
 assert.equal(closeUncertainTechnicalOwner({...chat,messages:[{...row,providerMessageId:"accepted"}]},expired,origin,"admin",reason,now),null);
 assert.equal(closeUncertainTechnicalOwner(chat,expired,{...origin,instance:"other"},"admin",reason,now),null);
 const closed=closeUncertainTechnicalOwner(chat,expired,origin,"admin",reason,now);
 assert.equal(closed.botPaused,true);assert.equal(closed.technicalRelayOwner,undefined);assert.equal(closed.assistantHandoffAt,undefined);
 assert.deepEqual(closed.messages[0],row);assert.equal(closed.messages.at(-1).direction,"event");assert.match(closed.messages.at(-1).text,/Entrega não comprovada/);
 assert.equal(expired.state.pendingDispatch.requestId,id);assert.equal(closed.messages[0].status,"unknown");
 assert.equal(closeUncertainTechnicalOwner(closed,expired,origin,"admin",reason,now),null);
});
