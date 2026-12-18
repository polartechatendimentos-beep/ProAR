import assert from "node:assert/strict";
import {readPushResponse} from "../lib/chatdesk-push-client.ts";

const savedFetch=globalThis.fetch;
let calls=0;
try {
 globalThis.fetch=async (_url,{signal})=>{
  calls++;
  return new Response(new ReadableStream({
   start(stream) {signal.addEventListener("abort",()=>stream.error(signal.reason),{once:true});},
  }));
 };
 await assert.rejects(readPushResponse("/push",{method:"POST"},15),e=>e.name==="TimeoutError");
 assert.equal(calls,1,"A timed-out write must not be silently retried");
 const controller=new AbortController();
 const pending=readPushResponse("/push",{signal:controller.signal},1000);
 controller.abort();
 await assert.rejects(pending,e=>e.name==="AbortError");
 globalThis.fetch=async()=>Response.json({active:true,deviceKey:"fixture"});
 const result=await readPushResponse("/push",{},1000);
 assert.equal(result.response.ok,true);
 assert.deepEqual(result.data,{active:true,deviceKey:"fixture"});
} finally {globalThis.fetch=savedFetch;}
console.log("Push: timeout no corpo, cancelamento de consulta e gravação sem repetição automática.");
