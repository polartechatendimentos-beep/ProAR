import test from "node:test";
import assert from "node:assert/strict";
import {createSessionForUser,createSession,readSession} from "../lib/proar-auth.ts";

test("session token only serializes allowlisted claims and rejects inactive local users",()=>{
 const previousSecret=process.env.PROAR_SESSION_SECRET,previousUsers=process.env.PROAR_USERS_JSON;
 try{
  process.env.PROAR_SESSION_SECRET="test-only-session-secret-0123456789";
  const user={username:"fixture",displayName:"Fixture",role:"Técnico",permissions:["os.visualizar"],companyId:"company-test",companySlug:"fixture",entitledModules:["os"],legacy:true,passwordHash:"synthetic-hash-not-a-real-credential",active:true,internalNote:"private-fixture"};
  const token=createSessionForUser(user);
  const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));
  assert.equal(Object.hasOwn(claims,"passwordHash"),false);
  assert.equal(Object.hasOwn(claims,"active"),false);
  assert.equal(Object.hasOwn(claims,"internalNote"),false);
  assert.equal(readSession(token)?.companyId,user.companyId);
  assert.deepEqual(readSession(token)?.permissions,user.permissions);
  assert.deepEqual(readSession(token)?.entitledModules,user.entitledModules);
  process.env.PROAR_USERS_JSON=JSON.stringify([{...user,active:false}]);
  assert.equal(createSession("fixture"),"");
  process.env.PROAR_USERS_JSON=JSON.stringify([user]);
  const legacyToken=createSession("fixture");
  assert.ok(legacyToken);
  assert.equal(Object.hasOwn(JSON.parse(Buffer.from(legacyToken.split(".")[1],"base64url").toString("utf8")),"passwordHash"),false);
 }finally{
  if(previousSecret===undefined)delete process.env.PROAR_SESSION_SECRET;else process.env.PROAR_SESSION_SECRET=previousSecret;
  if(previousUsers===undefined)delete process.env.PROAR_USERS_JSON;else process.env.PROAR_USERS_JSON=previousUsers;
 }
});
