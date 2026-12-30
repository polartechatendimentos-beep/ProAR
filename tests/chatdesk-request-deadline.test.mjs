import test from "node:test";
import assert from "node:assert/strict";
import {chatdeskJson,ChatdeskRequestTimeout} from "../lib/chatdesk-request-deadline.ts";

test("chatdesk bounds a stalled request, aborts once and never retries writes",async t=>{
 let calls=0,aborted=false;
 t.mock.method(globalThis,"fetch",(_url,init)=>new Promise((_resolve,reject)=>{
  calls++;
  init.signal.addEventListener("abort",()=>{aborted=true;reject(new DOMException("Abortado","AbortError"));},{once:true});
 }));
 await assert.rejects(()=>chatdeskJson("/fixture",{method:"POST"},10),ChatdeskRequestTimeout);
 assert.equal(aborted,true);assert.equal(calls,1);
});
test("chatdesk preserves response and respects parent cancellation",async t=>{
 t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({revision:2}),{status:200}));
 const result=await chatdeskJson("/fixture",{},100);
 assert.equal(result.response.status,200);assert.equal(result.data.revision,2);
 t.mock.restoreAll();
 const parent=new AbortController();
 t.mock.method(globalThis,"fetch",(_url,init)=>new Promise((_resolve,reject)=>{
  init.signal.addEventListener("abort",()=>reject(new DOMException("Abortado","AbortError")),{once:true});
 }));
 const pending=chatdeskJson("/fixture",{signal:parent.signal},1000);
 parent.abort();
 await assert.rejects(pending,{name:"AbortError"});
});
