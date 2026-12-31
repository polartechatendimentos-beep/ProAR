import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSessionForUser, readSession, SESSION_SECONDS, REMEMBERED_ADMIN_SECONDS, sessionCookieLifetime } from "../lib/proar-auth.ts";
test("Lembrar de mim is bounded, signed and invalidated by a credential change",()=>{
 const keys=["PROAR_SESSION_SECRET","PROAR_POLARTECH_TIAGO_PASSWORD"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 try {
  process.env.PROAR_SESSION_SECRET="synthetic-session-secret-with-32-characters";
  process.env.PROAR_POLARTECH_TIAGO_PASSWORD="synthetic-fixture-not-real";
  const admin={username:"tiago.viana",displayName:"Fixture",role:"Administrador",permissions:["*"],companyId:"polartech-principal"};
  const standard=createSessionForUser(admin);
  const remembered=createSessionForUser(admin,"tiago");
  assert.ok(sessionCookieLifetime(standard)<=SESSION_SECONDS);
  assert.ok(sessionCookieLifetime(remembered)>SESSION_SECONDS);
  assert.ok(sessionCookieLifetime(remembered)<=REMEMBERED_ADMIN_SECONDS);
  const claims=JSON.parse(Buffer.from(remembered.split(".")[1],"base64url"));
  assert.ok(!JSON.stringify(claims).includes(process.env.PROAR_POLARTECH_TIAGO_PASSWORD));
  assert.equal(readSession(remembered)?.username,"tiago.viana");
  assert.equal(readSession(remembered+"x"),null);
  assert.ok(sessionCookieLifetime(createSessionForUser({...admin,role:"Técnico"},"tiago"))<=SESSION_SECONDS);
  assert.ok(sessionCookieLifetime(createSessionForUser({...admin,legacy:true},"tiago"))<=SESSION_SECONDS);
  process.env.PROAR_POLARTECH_TIAGO_PASSWORD="changed-synthetic-fixture";
  assert.equal(readSession(remembered),null);
  assert.ok(readSession(standard));
 }finally{for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}}
});
test("Lock uses real logout, clears offline authentication and propagates to open tabs",()=>{
 const source=readFileSync(new URL("../lib/client-session-lock.ts",import.meta.url),"utf8");
 const control=readFileSync(new URL("../components/SessionLockButton.tsx",import.meta.url),"utf8");
 const erp=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 const inbox=readFileSync(new URL("../app/atendimento/page.tsx",import.meta.url),"utf8");
 assert.match(erp,/JSON.stringify\(\{ username, password, tenant, remember \}\)/);
 assert.match(erp,/Bloquear sistema ou trocar usuário/);
 assert.match(inbox,/<SessionLockButton\/>/);
 assert.match(source,/method:"DELETE"/);
 assert.match(source,/status.authenticated !== false/);
 assert.match(source,/proar-offline-session/);
 assert.match(source,/proar-mobile-offline-lease-v1/);
 assert.match(control,/addEventListener\("storage"/);
 assert.match(source,/location.replace\("\/"\)/);
});

test("Cadeado deduplicates clicks, invalidates stored login only on server confirmation", async()=>{
 const {lockProarSession,SESSION_LOCK_EVENT}=await import("../lib/client-session-lock.ts");
 const oldFetch=globalThis.fetch;
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,"window"), oldStorage=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
 const events=[];
 const store=new Map([["proar-offline-session","fixture"],["proar-mobile-offline-lease-v1","fixture"],["unrelated-draft","protected"]]);
 Object.defineProperty(globalThis,"window",{configurable:true,value:{location:{replace:url=>events.push(["redirect",url])}}});
 Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{removeItem:key=>store.delete(key),setItem:(key,value)=>store.set(key,value)}});
 try{
  let requests=0;
  globalThis.fetch=async(_url,options)=>{requests++;assert.equal(options.method,"DELETE");return {ok:false}};
  await assert.rejects(lockProarSession());
  assert.equal(store.get("proar-offline-session"),"fixture");
  assert.deepEqual(events,[]);
  globalThis.fetch=async()=>{requests++;return {ok:true,json:async()=>({authenticated:true})}};
  await assert.rejects(lockProarSession());
  assert.equal(store.get("proar-mobile-offline-lease-v1"),"fixture");
  globalThis.fetch=async()=>{requests++;return {ok:true,json:async()=>({authenticated:false})}};
  await Promise.all([lockProarSession(),lockProarSession()]);
  assert.equal(requests,3);
  assert.equal(store.has("proar-offline-session"),false);
  assert.equal(store.has("proar-mobile-offline-lease-v1"),false);
  assert.equal(store.has("unrelated-draft"),true);
  assert.ok(store.has(SESSION_LOCK_EVENT));
  assert.deepEqual(events,[["redirect","/"]]);
 }finally{
  globalThis.fetch=oldFetch;
  if(oldWindow)Object.defineProperty(globalThis,"window",oldWindow);else delete globalThis.window;
  if(oldStorage)Object.defineProperty(globalThis,"localStorage",oldStorage);else delete globalThis.localStorage;
 }
});
