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
