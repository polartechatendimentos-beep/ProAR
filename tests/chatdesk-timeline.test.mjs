import test from "node:test";
import assert from "node:assert/strict";
import {mixedTimeline,verifiedTimelineAddress,verifiedEnvelope,verifiedTimelineEnvelope,timelineScopeFields,timelineMailKey} from "../lib/chatdesk-timeline.ts";
import {readFile} from "node:fs/promises";

test("only one matching account and address may be associated with a conversation",()=>{
 const phone="5517991234567",owner={id:"customer-1",status:"Ativo",phone:"(17) 99123-4567",email:"Pessoa@Example.Invalid"};
 assert.equal(verifiedTimelineAddress(phone,[owner,{phone:"5517990000000",email:"outra@example.invalid"}]),"pessoa@example.invalid");
 assert.equal(verifiedTimelineAddress(phone,[owner,{whatsapp:phone,email:"outra@example.invalid"}]),"");
 assert.equal(verifiedTimelineAddress(phone,[owner,{phone:"5517990000000",email:"pessoa@example.invalid"}]),"");
 assert.equal(verifiedTimelineAddress(phone,[{...owner,email:"pessoa@example.invalid,outra@example.invalid"}]),"");
 assert.equal(verifiedEnvelope([{address:"pessoa@example.invalid"}],"pessoa@example.invalid"),true);
 assert.equal(verifiedEnvelope([{address:"outra@example.invalid"}],"pessoa@example.invalid"),false);
 assert.equal(verifiedEnvelope([{address:"pessoa@example.invalid"},{address:"outra@example.invalid"}],"pessoa@example.invalid"),false);
});

test("email cards are ordered by timestamp, keep distinct mailbox ids, and do not duplicate",()=>{
 const mail={accountId:"a",validity:"1",uid:7,date:"2026-12-13T14:00:00Z"};
 assert.notEqual(timelineMailKey(mail),timelineMailKey({...mail,folder:"sent"}));
 const history=mixedTimeline([{at:"2026-12-13T15:00:00Z"},{at:"2026-12-13T13:00:00Z"}],[mail,mail,{...mail,accountId:"b"},{...mail,uid:8,date:"invalid"}]);
 assert.deepEqual(history.map(row=>row.kind),["message","mail","mail","message"]);
});

test("the linked route rechecks tenant, access and Reply-To before SMTP",async()=>{
 const route=await readFile(new URL("../app/api/atendimento/webmail/route.ts",import.meta.url),"utf8");
 const compose=await readFile(new URL("../app/atendimento/TimelineEmailCompose.tsx",import.meta.url),"utf8");
 const a=route.indexOf("async function authorizedTimelineAddress"),b=route.indexOf("export async function GET");
 assert.match(route.slice(a,b),/canReadChat\(scope.actor,chat\)/);
 assert.match(route.slice(a,b),/canonicalCompanyId!==scope.companyId/);
 assert.match(route.slice(a,b),/clientes\.visualizar/);
 const guard=route.slice(route.indexOf("if(body.timelinePhone!==undefined)"),route.indexOf("const smtp"));
 assert.match(guard,/verifiedEnvelope\(mail\?.from\?\.value,expected\)/);
 assert.match(guard,/verifiedEnvelope\(\(mail\?.replyTo\|\|mail\?.from\)\?\.value,expected\)/);
 assert.match(compose,/if\(!active\|\|!account/);
 assert.match(compose,/timelinePhone:phone/);
});

test("timeline requires an active, unique customer, verified account and direct mailbox correspondence",()=>{
 const p="5517991234567",owner={id:"c1",status:"Ativo",phone:p,email:"cliente@example.invalid"};
 assert.equal(verifiedTimelineAddress(p,[{...owner,status:"Inativo"}]),"");
 assert.equal(verifiedTimelineAddress(p,[owner,{...owner,phone:"5517990000000",email:"other@example.invalid"}]),"");
 const context={timelinePhone:p,timelineChannel:"2",timelineAccountNumber:"551721222806",timelineEventId:"event-1"};
 assert.deepEqual(timelineScopeFields(context),context);
 assert.equal(timelineScopeFields({...context,timelineChannel:"group"}),null);
 assert.equal(timelineScopeFields({...context,timelineAccountNumber:""}),null);
 const c="cliente@example.invalid",b="conta@example.invalid",inbox={from:[{address:c}],to:[{address:b}]};
 assert.equal(verifiedTimelineEnvelope("inbox",inbox,c,b),true);
 assert.equal(verifiedTimelineEnvelope("sent",{from:inbox.to,to:inbox.from},c,b),true);
 assert.equal(verifiedTimelineEnvelope("sent",inbox,c,b),false);
 assert.equal(verifiedTimelineEnvelope("inbox",{...inbox,cc:[{address:"outra@example.invalid"}]},c,b),false);
});
