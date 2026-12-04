import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {runInNewContext} from "node:vm";

const source=await readFile(new URL("../public/sw.js",import.meta.url),"utf8");
const origin="https://test.invalid";
function fixture(){
 const known=new Map(),handlers=new Map();
 const keyFor=request=>new URL(typeof request==="string"?request:request.url,origin).href;
 const open=async name=>{
   if(!known.has(name))known.set(name,new Map());
   const rows=known.get(name);
   return {match:async request=>rows.get(keyFor(request))?.clone(),put:async (request,response)=>rows.set(keyFor(request),response.clone()),delete:async request=>rows.delete(keyFor(request)),keys:async()=>[...rows.keys()].map(url=>({url}))};
 };
 const caches={open,keys:async()=>[...known.keys()],delete:async name=>known.delete(name)};
 let net=async()=>{throw new Error("offline")};
 runInNewContext(source,{URL,Response,AbortController,setTimeout,clearTimeout,caches,fetch:(...args)=>net(...args),self:{location:{origin},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(key,handler)=>handlers.set(key,handler)}});
 function event(kind,args={}){
  let result;handlers.get(kind)({...args,waitUntil:promise=>{result=promise},respondWith:promise=>{result=promise}});
  return result;
 }
 return {event,open,known,setNetwork:fn=>{net=fn}};
}

test("failed update keeps the last usable system and mobile shells with their asset chunks",async()=>{
 const f=fixture();
 const old=await f.open("proar-shell-old");
 const complete=await f.open("proar-shell-previous");
 await old.put("/",new Response("obsolete"));
 await complete.put("/",new Response("desktop-v8"));
 await complete.put("/mobile",new Response("mobile-v8"));
 await complete.put("/_next/static/legacy-app.js",new Response("legacy js"));
 const business=await f.open("unrelated-business-cache");
 await business.put("/some-other-app",new Response("do not delete"));
 await f.event("install");
 await f.event("activate");
 assert.equal(f.known.has("proar-shell-old"),false);
 assert.equal(f.known.has("unrelated-business-cache"),true);
 assert.equal(await (await f.event("fetch",{request:{method:"GET",mode:"navigate",url:origin+"/?tab=pdv"}})).text(),"desktop-v8");
 assert.equal(await (await f.event("fetch",{request:{method:"GET",mode:"navigate",url:origin+"/mobile"}})).text(),"mobile-v8");
 assert.equal(await (await f.event("fetch",{request:{method:"GET",mode:"cors",url:origin+"/_next/static/legacy-app.js"}})).text(),"legacy js");
 const sent=[];await f.event("message",{data:{type:"PREPARE_SYSTEM_SHELL"},ports:[{postMessage:value=>sent.push(value.ok)}]});
 assert.deepEqual(sent,[true]);
 assert.equal(f.event("fetch",{request:{method:"POST",mode:"cors",url:origin+"/api/state"}}),undefined);
 assert.equal(f.event("fetch",{request:{method:"GET",mode:"cors",url:origin+"/api/state"}}),undefined);
});

test("no first-boot fallback is reported if the current shell was never prepared",async()=>{
 const f=fixture(),sent=[];
 await f.event("message",{data:{type:"PREPARE_SYSTEM_SHELL"},ports:[{postMessage:value=>sent.push(value.ok)}]});
 assert.deepEqual(sent,[false]);
});

test("consultar prontidão não baixa arquivos nem confunde duas telas",async()=>{
 const f=fixture(),sent=[];
 f.setNetwork(()=>{throw new Error("verificação de prontidão não deve acessar a rede")});
 const backup=await f.open("proar-shell-previous");
 await backup.put("/",new Response("desktop cache"));
 await f.event("message",{data:{type:"CHECK_SYSTEM_SHELL"},ports:[{postMessage:value=>sent.push(value.ok)}]});
 await f.event("message",{data:{type:"CHECK_MOBILE_SHELL"},ports:[{postMessage:value=>sent.push(value.ok)}]});
 assert.deepEqual(sent,[true,false]);
});
