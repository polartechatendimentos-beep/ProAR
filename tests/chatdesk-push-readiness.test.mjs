import test from "node:test";
import assert from "node:assert/strict";
import {pushReadiness,pushRevokeConfirmed} from "../lib/chatdesk-push-client.ts";

const now=10000, server={active:true,until:now+500,deviceKey:"device-a"};
const found={permission:"granted",subscription:"found",key:"device-a"};
test("V92: teste de push exige a mesma inscrição, permissão local e prazo válido",()=>{
 assert.equal(pushReadiness(server,found,now),"ready");
 for(const [observation,expected] of [
  [{...found,permission:"unsupported"},"unsupported"],
  [{...found,permission:"denied"},"permission_denied"],
  [{...found,permission:"default"},"permission_pending"],
  [{permission:"granted",subscription:"unverified"},"unverified"],
  [{permission:"granted",subscription:"none"},"subscription_missing"],
  [{...found,key:"device-b"},"other_device"],
 ])assert.equal(pushReadiness(server,observation,now),expected);
 assert.equal(pushReadiness(server,found,server.until),"expired");
 assert.equal(pushReadiness({active:false},found,now),"not_registered");
 assert.equal(pushReadiness({...server,until:NaN},found,now),"unverified");
 assert.equal(pushReadiness({...server,deviceKey:null},found,now),"unverified");
});
test("V92: revogação exige resposta positiva explícita, não só HTTP 200",()=>{
 const ok=new Response(null,{status:200}),fail=new Response(null,{status:409});
 assert.equal(pushRevokeConfirmed(ok,{active:false}),true);
 for(const value of [null,{},false,{active:0},{active:true},{active:"false"}])
  assert.equal(pushRevokeConfirmed(ok,value),false);
 assert.equal(pushRevokeConfirmed(fail,{active:false}),false);
});
