import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../components/FieldOrderEditor.tsx",import.meta.url),"utf8");
test("unreadable order draft is not treated as an empty draft",()=>{
 const load=source.slice(source.indexOf("void loadOrderDraft("),source.indexOf("if(!draftReady || olderDraft"));
 assert.ok(load.includes("setDraftReadFailed(true);setDraftReady(false);"));
 assert.ok(!load.includes("Salve no servidor para preservar os dados."));
 assert.ok(source.includes("if(!draftReady || olderDraft || draftReadFailed)return;"));
});
test("technician can retry local draft recovery before editing",()=>{
 assert.ok(source.includes("setDraftReadRetry(value=>value+1)"));
 assert.ok(source.includes("order.fieldVersion,order.editToken,draftReadRetry"));
 assert.ok(source.includes("Tentar recuperar rascunho"));
 assert.ok(source.includes("disabled={busy||confirmed||!draftReady"));
});

test("failed pending list is distinguished from an empty queue",()=>{
 const shell=readFileSync(new URL("../components/ProARFieldMobile.tsx",import.meta.url),"utf8");
 assert.ok(shell.includes("if(!cancelled)setPendingReadError(pendingScope)"));
 assert.ok(!shell.includes("if(!cancelled)setPendingState({scope:pendingScope,orders:[]})"));
 assert.ok(shell.includes("pendingReadError===pendingScope"));
 assert.ok(shell.includes("Conferir envios novamente"));
});
