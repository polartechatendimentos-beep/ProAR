import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("auth audit report is read-only, primary scoped and does not accept tenant override",()=>{
 const route=readFileSync(new URL("../app/api/automation/auth-audit/route.ts",import.meta.url),"utf8");
 assert.match(route,/s\.role!=="Administrador"/);
 assert.match(route,/s\.companyId!==company/);
 assert.match(route,/s\.companySlug!==slug/);
 assert.match(route,/request\.nextUrl\.hostname!==host/);
 assert.match(route,/hasPermission\(s,"auditoria\.visualizar"\)/);
 assert.match(route,/validateCompanyAccess\(company\)/);
 assert.match(route,/if\(request\.nextUrl\.search\)/);
 assert.match(route,/WHERE tenant_key=\$1/);
 assert.match(route,/authAuditTenant\(host,requiredSecret/);
 assert.match(route,/if\(!enabled\)return reply\(\{enabled,rateLimitEnabled,windowHours:24,rows:null/);
 assert.doesNotMatch(route,/export async function (POST|PUT|PATCH|DELETE)/);
});
