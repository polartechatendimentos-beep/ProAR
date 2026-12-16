import test from "node:test";
import assert from "node:assert/strict";
import { authRateLimitKey, authAttemptAllowed, AUTH_ATTEMPT_LIMIT, enforceAuthRateLimit } from "../lib/auth-rate-limit.ts";
const secret="synthetic-test-key-01234567890123456789";
const h=value=>new Headers({"x-vercel-forwarded-for":value});
test("auth limits use only a trusted platform header and pseudonymous IP keys",()=>{
 const key=authRateLimitKey(h("192.0.2.15"),secret,true);
 assert.match(key,/^[a-f0-9]{64}$/);
 assert.equal(key,authRateLimitKey(h("192.0.2.15"),secret,true));
 assert.notEqual(key,authRateLimitKey(h("192.0.2.16"),secret,true));
 assert.notEqual(key,authRateLimitKey(h("192.0.2.15"),secret+"2",true));
 assert.equal(authRateLimitKey(h("192.0.2.15"),secret,false),null);
 assert.equal(authRateLimitKey(new Headers({"x-forwarded-for":"192.0.2.15"}),secret,true),null);
 assert.equal(authRateLimitKey(h("192.0.2.15,192.0.2.16"),secret,true),null);
 assert.equal(authRateLimitKey(h("2001:db8::1"),secret,true),authRateLimitKey(h("2001:0db8:0:0:0:0:0:1"),secret,true));
});
test("auth rejects malformed counts and requests above threshold",()=>{
 for(const n of [1,AUTH_ATTEMPT_LIMIT])assert.equal(authAttemptAllowed(n),true);
 for(const n of [0,AUTH_ATTEMPT_LIMIT+1,NaN,null,"1",1.5])assert.equal(authAttemptAllowed(n),false);
});
test("auth limiter is disabled by default and fails closed when enabled without trusted IP",async()=>{
 const prev=process.env.PROAR_AUTH_RATE_LIMIT_ENABLED;
 try {
  delete process.env.PROAR_AUTH_RATE_LIMIT_ENABLED;
  await enforceAuthRateLimit(new Request("https://example.invalid/api/auth"));
  process.env.PROAR_AUTH_RATE_LIMIT_ENABLED="true";
  await assert.rejects(enforceAuthRateLimit(new Request("https://example.invalid/api/auth")),{status:503});
 }finally{
  if(prev===undefined)delete process.env.PROAR_AUTH_RATE_LIMIT_ENABLED;else process.env.PROAR_AUTH_RATE_LIMIT_ENABLED=prev;
 }
});
