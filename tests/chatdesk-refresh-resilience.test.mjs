import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../app/atendimento/page.tsx",import.meta.url),"utf8");
const load=source.slice(source.indexOf("const loadChat = useCallback"),source.indexOf("// Initial synchronization"));
test("chat refresh preserves loaded conversation on temporary failure",()=>{
 const failure=load.slice(load.indexOf("} catch (error)"));
 assert.ok(failure.includes("setFeedback("));
 assert.ok(!failure.includes("setChat(null)"));
});
test("chat refresh ignores obsolete success and failure responses",()=>{
 assert.ok(load.includes("const run=++chatRequest.current"));
 assert.equal((load.match(/run===chatRequest.current && scope===viewGeneration.current && selection.current === phone/g)||[]).length,3);
 assert.ok(load.includes("previous.revision > data.chat.revision"));
});

test("revoked access clears the conversation without preserving confidential cached data",()=>{
 const denied=load.slice(load.indexOf("if ([401,403,404]"),load.indexOf("const data = await response.json()"));
 assert.ok(denied.includes("setChat(null)"));
 assert.ok(denied.includes("return;"));
});
test("background polling does not overlap an in-flight queue or chat request",()=>{
 assert.match(source,/queueInFlight.current\+\+/);
 assert.match(source,/queueInFlight.current--/);
 assert.match(source,/chatInFlight.current\+\+/);
 assert.match(source,/finally \{ chatInFlight.current--; \}/);
 assert.ok(source.includes("if(!queueInFlight.current)void loadQueue()"));
 assert.ok(source.includes("selected&&!chatInFlight.current"));
});
