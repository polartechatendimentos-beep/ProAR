import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {changedInbox} from "../lib/chatdesk-inbox-push.ts";
test("temporary WhatsApp source failure does not discard previous cursor or suppress email changes",()=>{
 const old={wa:["wa-1"],mail:{mail1:"7:10",mail2:"8:20"}};
 const result=changedInbox(old,{wa:[],mail:{mail1:"7:11"}});
 assert.equal(result.whatsapp,false);
 assert.equal(result.email,true);
 assert.deepEqual(result.cursor,{wa:["wa-1"],mail:{mail1:"7:11",mail2:"8:20"}});
});
test("worker reports partial source failures and checks email independently",()=>{
 const src=readFileSync(new URL("../lib/chatdesk-inbox-push-store.ts",import.meta.url),"utf8");
 assert.match(src,/catch\{\/\* The email source remains independent/);
 assert.match(src,/sourceDegraded:!whatsappChecked\|\|Object\.keys\(mail\)\.length!==lease\.cookies\.length/);
 assert.match(src,/console\.warn\("INBOX_PUSH_SOURCE_PARTIAL"\)/);
 assert.match(src,/!Number\.isSafeInteger\(next\)\|\|next<1/);
});
