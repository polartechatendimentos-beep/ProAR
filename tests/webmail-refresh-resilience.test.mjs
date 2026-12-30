import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../app/atendimento/Webmail.tsx",import.meta.url),"utf8");
const poll=source.slice(source.indexOf("const poll=async()=>"),source.indexOf("async function openAccount"));
test("webmail discovers accounts even after initial load fails",()=>{
 assert.ok(source.includes("if(busy)return;\n   const ctrl=new AbortController();\n   const poll"));
 assert.ok(poll.includes('api<Watch>("?watch=1"'));
 assert.ok(poll.includes("setAccounts(current.accounts)"));
 assert.ok(!source.includes("if(!accounts.length||busy)return;"));
});
test("webmail retries an initially unavailable active mailbox",()=>{
 assert.ok(poll.includes("entry.id===active&&!list.connected"));
 assert.ok(poll.includes("next.connected){setList(next)"));
});
test("webmail informs users of session expiry without changing credential lifetime",()=>{
 assert.match(source,/sessão desta conta expira após 8 horas/);
 assert.ok(source.includes('remember:data.get("remember")==="on"'));
});

test("composer remains associated with its original account across expired mailbox and collapsed view",()=>{
 assert.match(poll,/if\(compose\)\{setList\(empty\);setSignatureReady\(false\);\}/);
 assert.match(source,/compose&&composeAccount&&<WebmailComposer/);
 assert.match(source,/hidden=\{!expanded\} className=\{styles.expandedBody\}/);
 assert.match(source,/connectionReady=\{composeReady\}/);
 assert.match(source,/if\(!composeReadyRef.current/);
 assert.match(source,/account:composeAccount.id/);
});
