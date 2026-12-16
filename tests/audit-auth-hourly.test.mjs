import test from "node:test";
import assert from "node:assert/strict";
import {authAuditOutcome,authAuditTenant,recordAuthAudit} from "../lib/auth-audit.ts";

test("audit records bounded outcome classes and pseudonymous normalized host keys",()=>{
 for(const [status,outcome] of [[200,"success"],[401,"invalid"],[403,"denied"],[429,"limited"],[500,"unavailable"],[503,"unavailable"],[400,"invalid_request"],[415,"invalid_request"]])assert.equal(authAuditOutcome(status),outcome);
 const secret="synthetic-audit-test-secret";
 const a=authAuditTenant(" EXAMPLE.INVALID ",secret);
 assert.match(a,/^[0-9a-f]{64}$/);
 assert.equal(a,authAuditTenant("example.invalid",secret));
 assert.notEqual(a,authAuditTenant("other.invalid",secret));
 assert.notEqual(a,authAuditTenant("example.invalid",secret+"2"));
});
test("audit disabled does not require database or request credentials",async()=>{
 const prev=process.env.PROAR_AUTH_AUDIT_ENABLED;
 try{delete process.env.PROAR_AUTH_AUDIT_ENABLED;await recordAuthAudit(new Request("https://example.invalid/api/auth"),401);}
 finally{if(prev===undefined)delete process.env.PROAR_AUTH_AUDIT_ENABLED;else process.env.PROAR_AUTH_AUDIT_ENABLED=prev;}
});
