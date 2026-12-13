import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {stripTypeScriptTypes} from "node:module";
import {createHash,createECDH,randomBytes} from "node:crypto";
import {safePushEndpoint,pushKeys,changedInbox,validatePushSubscriptionKeys,allowedPushOperator,inboxInboundKey,selectImmediateInbound,inboxConversationTarget} from "../lib/chatdesk-inbox-push.ts";
const source=stripTypeScriptTypes(await readFile(new URL("../lib/chatdesk-inbox-push-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="fixture-company",actor="admin",endpoint="https://fcm.googleapis.com/fcm/send/test-device-123";
const key=createECDH("prime256v1");key.generateKeys();
const client=createECDH("prime256v1");client.generateKeys();
const subscription={p256dh:client.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")};
let stored=null,failSave=false,failBaseline=false;
const api=runInNewContext(source+"\n({registerInboxPush,inboxPushStatus,InboxPushRegistrationError})",{
 createHash,process:{env:{PROAR_PRIMARY_COMPANY_ID:company,PROAR_INBOX_PUSH_OPERATOR:actor,PROAR_INBOX_PUSH_ENABLED:"true",PROAR_INBOX_PUSH_PRIVATE_KEY:key.getPrivateKey().toString("base64url"),PROAR_INBOX_PUSH_SUBJECT:"mailto:fixture@example.com"}},
 pushKeys,safePushEndpoint,validatePushSubscriptionKeys,allowedPushOperator,changedInbox,inboxInboundKey,selectImmediateInbound,inboxConversationTarget,
 requiredSecret:()=> "fixture-secret-for-push-test-only",assertActiveWhatsAppCompany:async id=>assert.equal(id,company),
 chatDb:async()=>({url:"https://db.invalid",key:"fixture"}),tenantHeaders:()=>({}),
 databaseFetch:async()=>({ok:true,json:async()=>stored?[{payload:structuredClone(stored)}]:[]}),
 commitJsonState:async(_fetch,_url,_headers,_id,_previous,payload)=>{if(failSave)return {ok:false};stored=structuredClone(payload);return {ok:true};},
 encryptTenantSecret:v=>v,decryptTenantSecret:v=>v,readWebmailAccounts:()=>new Map(),
 listFullVisibleChats:async()=>{if(failBaseline)throw Error("fixture error");return {items:[]};},chatSectors:[],AbortSignal,
});
const register=(mail=false,details=true,until=Date.now()+600000,keys=subscription)=>api.registerInboxPush(company,actor,endpoint,[],mail,until,keys,details);
const initial=await api.inboxPushStatus(company,actor);assert.equal(initial.active,false);
await assert.rejects(()=>register(true),e=>e.code==="mail_not_connected");
assert.equal(stored,null);
await assert.rejects(()=>register(false,true,Date.now()-1),e=>e.code==="session_expired");
await assert.rejects(()=>register(false,true,Date.now()+600000,{}),e=>e.code==="invalid_subscription");
failBaseline=true;await assert.rejects(()=>register(),e=>e.code==="baseline_failed");failBaseline=false;
failSave=true;await assert.rejects(()=>register(),e=>e.code==="save_failed");failSave=false;
const saved=await register();
assert.equal(saved.active,true);assert.equal(saved.showDetails,true);assert.equal(saved.mailboxes,0);
assert.equal(saved.deviceKey,createHash("sha256").update(endpoint).digest("hex"));
assert.equal(JSON.stringify(saved).includes(endpoint),false);
const reopened=await api.inboxPushStatus(company,actor);
assert.deepEqual({...reopened},{...saved});
const other=await api.inboxPushStatus(company,"other");assert.equal(other.active,false);assert.equal(other.deviceKey,null);
assert.equal((await register(false,false)).showDetails,false);
console.log("Push: confirmação persistida, restauração e falhas de inscrição.");
