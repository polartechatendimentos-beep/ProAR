import assert from "node:assert/strict";
import {test} from "node:test";
import {operationalPriorities,campaignPriorityCounts} from "../lib/automation-operational-priorities.ts";
test("priority order and unavailable sources are explicit",()=>{
 const rows=operationalPriorities({campaign_due:2,review_due:4,outbound_uncertain:1,overdue_tasks:3,unlinked:0},["operations","relationship"]);
 assert.deepEqual(rows.map(r=>r.code),["outbound_uncertain","overdue_tasks","review_due"]);
 assert.deepEqual(operationalPriorities({review_due:NaN},["relationship"]),[]);
});
test("campaign priorities are review-only; exclude archived or future schedules",()=>{
 const now=Date.parse("2026-12-11T00:00:00Z");
 assert.deepEqual(campaignPriorityCounts([{status:"review"},{status:"approved",check:{status:"scheduled",scheduledAt:"2026-12-10T00:00:00Z"}},{status:"approved",check:{status:"scheduled",scheduledAt:"2026-12-12T00:00:00Z"}},{status:"approved",check:{status:"blocked"}},{status:"archived",check:{status:"blocked"}}],now),{campaign_review:1,campaign_due:1,campaign_blocked:1});
 assert.throws(()=>campaignPriorityCounts([{status:"approved",check:{status:"scheduled",scheduledAt:"invalid"}}],now));
});
