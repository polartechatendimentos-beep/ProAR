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
 assert.equal((load.match(/run===chatRequest.current && scope===viewGeneration.current && selection.current === phone/g)||[]).length,2);
 assert.ok(load.includes("previous.revision > data.chat.revision"));
});
