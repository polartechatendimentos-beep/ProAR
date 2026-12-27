import test from "node:test";
import assert from "node:assert/strict";
import {transcribeTenantAudio} from "../lib/proar-tenant-audio-transcription.ts";
const credential={source:"company",apiKey:"synthetic-not-a-real-key"},audio={kind:"áudio",mime:"audio/ogg",bytes:Uint8Array.from([1,2,3])};
test("OpenAI contract is multipart with audio only, company key and fixed transcription model; fixture only",async()=>{
 let calls=0;const result=await transcribeTenantAudio(credential,audio,async(url,opts)=>{
  calls++;assert.equal(url,"https://api.openai.com/v1/audio/transcriptions");assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");assert.equal(opts.headers.Authorization,"Bearer synthetic-not-a-real-key");
  assert.deepEqual([...opts.body.keys()],["model","file"]);assert.equal(opts.body.get("model"),"gpt-transcribe");assert.equal(opts.body.get("file").name,"audio.ogg");assert.equal(opts.body.get("file").size,3);
  return new Response(JSON.stringify({text:"Áudio fictício"}),{status:200});
 });
 assert.equal(calls,1);assert.deepEqual(result,{status:"review_required",text:"Áudio fictício"});
});
test("no provider call for a global fallback or invalid audio; errors are classified without leaking response",async()=>{
 let calls=0;const fake=async()=>{calls++;return new Response("provider private error",{status:401});};
 assert.equal((await transcribeTenantAudio({...credential,source:"environment"},audio,fake)).status,"credential_unavailable");
 assert.equal((await transcribeTenantAudio(credential,{...audio,mime:"text/html"},fake)).status,"invalid_audio");assert.equal(calls,0);
 assert.equal((await transcribeTenantAudio(credential,audio,fake)).status,"credential_unavailable");
 assert.equal((await transcribeTenantAudio(credential,audio,async()=>new Response("",{status:429}))).status,"rate_limited");
 assert.equal((await transcribeTenantAudio(credential,audio,async()=>new Response(JSON.stringify({text:"[inaudível]"}),{status:200}))).status,"unreadable");
});
