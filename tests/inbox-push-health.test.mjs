import test from "node:test";
import assert from "node:assert/strict";
import {mergePushHealth,publicPushHealth} from "../lib/inbox-push-health.ts";
import {readFileSync} from "node:fs";
test("provider result does not overwrite a newer attempt; independent check timestamp survives",()=>{
 const first=mergePushHealth(undefined,{attemptAt:100,result:"pending",channels:["whatsapp"],checkedAt:100,check:"ok"});
 const next=mergePushHealth(first,{attemptAt:200,result:"accepted",channels:["agenda"]});
 assert.deepEqual(mergePushHealth(next,{attemptAt:100,result:"failed",channels:["email"]}),next);
 const check=mergePushHealth(next,{checkedAt:300,check:"partial"});
 assert.equal(check.result,"accepted");assert.equal(check.check,"partial");
});
test("diagnostics contain only enumerated data, never phone, credentials or message contents",()=>{
 const publicState=publicPushHealth({attemptAt:123,result:"accepted",channels:["email","email","unknown"],endpoint:"private",body:"message",checkedAt:0,check:"ok"});
 assert.deepEqual(publicState,{attemptAt:123,result:"accepted",channels:["email"]});
 assert.deepEqual(publicPushHealth(undefined),{});
});
test("health updates are scoped to the exact slot and consent, and UI does not imply delivery",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const store=read("lib/chatdesk-inbox-push-store.ts"),ui=read("app/atendimento/InboxPushSettings.tsx");
 assert.match(store,/const latest=await read\(lease.companyId,data.slot\),current=latest.lease/);
 assert.match(store,/current.actor!==lease.actor\|\|current.endpoint!==lease.endpoint\|\|current.started!==lease.started/);
 assert.match(store,/health:publicPushHealth\(own\?\.health\)/);
 assert.match(ui,/Aceito pelo provedor \(não comprova exibição\)/);
});
