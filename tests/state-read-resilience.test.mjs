import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../app/api/state/route.ts",import.meta.url),"utf8");
test("operational state read fails closed instead of returning an empty state on database errors",()=>{
 const read=source.slice(source.indexOf("async function readState("),source.indexOf("async function readOperationalStates("));
 assert.match(read,/if \(!response.ok\) throw new Error/);
 assert.match(read,/!Array.isArray\(rows\) \|\| rows.length > 1/);
 assert.match(read,/return payload \?\? null/);
});

test("operational write rejects malformed database records before merge",()=>{
 const put=source.slice(source.indexOf("export async function PUT"));
 assert.match(put,/!Array.isArray\(currentRows\) \|\| currentRows.length > 1/);
 assert.ok(put.indexOf('throw new Error("Resposta inválida da versão vigente.")')<put.indexOf("mergeOperationalView("));
});
