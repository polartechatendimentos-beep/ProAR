import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditOperationalReferences} from "../lib/audit-operational-references.ts";
const empty={orders:[],finance:[],products:[],stockBook:[],financialLedger:[]};
test("audit distinguishes missing, malformed, absent and ambiguous references without writing",()=>{
 const input={orders:[{id:"o1"},{id:"o2"},{id:"o2"},null,{}],finance:[{id:"f1",serviceOrderId:"o1"},{id:"f2",serviceOrderId:"o2"},{id:"f3",serviceOrderId:"missing"},{id:"f4",serviceOrderId:" o1"},{id:"f5"}],products:[{id:"p1"}],stockBook:[{id:"s1",productId:"p1"}],financialLedger:[{id:"l1",titleId:"f1"},{id:"l2",titleId:"other"}]};
 const before=JSON.stringify(input),r=auditOperationalReferences(input);
 assert.deepEqual(r.sources.orders,{total:5,invalidRows:1,invalidIds:1,duplicateIds:1});
 assert.deepEqual(r.links.financeOrder,{absent:1,invalid:1,missing:1,ambiguous:1,matched:1});
 assert.equal(r.links.stockProduct.matched,1);
 assert.equal(r.links.ledgerTitle.missing,1);
 assert.equal(r.readOnly,true);
 assert.equal(JSON.stringify(input),before);
});
test("audit refuses incomplete or oversized source instead of reporting false clean result",()=>{
 assert.throws(()=>auditOperationalReferences({...empty,finance:null}));
 assert.throws(()=>auditOperationalReferences({...empty,orders:Array(10001).fill({})}));
 assert.equal(auditOperationalReferences(empty).links.financeOrder.missing,0);
});
test("operational report route is read-only and bound to canonical company",()=>{
 const r=readFileSync(new URL("../app/api/automation/operational-integrity/route.ts",import.meta.url),"utf8");
 assert.match(r,/s\.companyId!==company/);
 assert.match(r,/s\.companySlug!==slug/);
 assert.match(r,/request\.nextUrl\.hostname!==slug/);
 assert.match(r,/validateCompanyAccess\(company\)/);
 assert.match(r,/WHERE id=\$1 AND payload->>'_companyId'=\$1/);
 assert.doesNotMatch(r,/export async function (POST|PUT|PATCH|DELETE)/);
});
