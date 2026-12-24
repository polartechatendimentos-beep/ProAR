import test from "node:test";
import assert from "node:assert/strict";
import {matchesInboxQuickView,matchesWorkFilter} from "../lib/chatdesk-work-filter.ts";
test("unread and awaiting filters remain independent; pinning does not imply unread",()=>{
 const flags={waiting:true,unread:false,pinned:true};
 assert.equal(matchesInboxQuickView("waiting",flags),true);
 assert.equal(matchesInboxQuickView("unread",flags),false);
 assert.equal(matchesInboxQuickView("pinned",flags),true);
 assert.equal(matchesInboxQuickView("all",flags),true);
 assert.equal(matchesWorkFilter({pinnedAt:"2026-12-01"},"pinned",0,false),true);
 assert.equal(matchesWorkFilter({pinnedAt:"2026-12-01"},"unread",0,false,false,false),false);
 assert.equal(matchesWorkFilter({},"unread",0,false,false,true),true);
});
