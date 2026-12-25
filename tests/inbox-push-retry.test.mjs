import test from "node:test";
import assert from "node:assert/strict";
import {createECDH,randomBytes} from "node:crypto";
import {pushRetryDelay,sendInboxPush} from "../lib/chatdesk-inbox-push.ts";
const ecdh=createECDH("prime256v1");do ecdh.generateKeys();while(ecdh.getPrivateKey().length!==32);
const key=ecdh.getPrivateKey().toString("base64url");
const client=createECDH("prime256v1");client.generateKeys();const keys={p256dh:client.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")};
const endpoint="https://fcm.googleapis.com/fcm/send/fixture-retry";
const sender=(fetcher,guard)=>sendInboxPush(endpoint,key,"mailto:fixture@example.com",fetcher,{keys,payload:{channel:"test"},retryGuard:guard});
test("explicit 429 refusal permits exactly one retry if the same device remains authorized",async()=>{
 let calls=0,checks=0,topics=[];
 const result=await sender(async(_url,options)=>{calls++;topics.push(options.headers.Topic);return new Response(null,{status:calls===1?429:201,headers:{"Retry-After":"0"}});},async()=>{checks++;return true});
 assert.equal(result,"accepted");assert.equal(calls,2);assert.equal(checks,1);assert.deepEqual(topics,["proar-test","proar-test"]);
});
test("revoked subscription, unknown transport result and permanent failures never retry",async()=>{
 let calls=0;
 await assert.rejects(()=>sender(async()=>{calls++;return new Response(null,{status:429,headers:{"Retry-After":"0"}});},async()=>false));assert.equal(calls,1);
 calls=0;await assert.rejects(()=>sender(async()=>{calls++;throw Error("timeout");},async()=>true));assert.equal(calls,1);
 calls=0;assert.equal(await sender(async()=>{calls++;return new Response(null,{status:410});},async()=>true),"expired");assert.equal(calls,1);
});
test("long pauses and ambiguous 5xx responses do not block webhook or duplicate uncertain deliveries",()=>{
 const response=(status,header)=>new Response(null,{status,headers:header===undefined?{}:{"Retry-After":header}});
 assert.equal(pushRetryDelay(response(429,"30")),null);assert.equal(pushRetryDelay(response(503)),null);
 assert.equal(pushRetryDelay(response(503,"1")),1000);assert.equal(pushRetryDelay(response(500,"0")),null);
});
