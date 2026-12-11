import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {reminderBand} from "../lib/automation-lifecycle-reminders.ts";
test("classifies due and upcoming internal reviews conservatively",()=>{
 assert.equal(reminderBand("deferred",-1,true,true),"overdue");
 assert.equal(reminderBand("deferred",0,true,true),"today");
 assert.equal(reminderBand("deferred",1,true,true),"upcoming");
 assert.equal(reminderBand("blocked",null,true,true),"blocked");
 assert.equal(reminderBand("reviewed",null,true,true),"reviewed");
 assert.equal(reminderBand("open",null,true,true),null);
 assert.equal(reminderBand("deferred",null,true,true),"inconsistent");
 assert.equal(reminderBand("deferred",0,false,true),"inconsistent");
 assert.equal(reminderBand("deferred",0,true,false),"inconsistent");
});
test("reminder endpoint is tenant-scoped and read-only with São Paulo clock",()=>{
 const src=readFileSync(new URL("../app/api/automation/lifecycle/reminders/route.ts",import.meta.url),"utf8");
 assert.match(src,/validateCompanyAccess\(company\)/);assert.match(src,/America\/Sao_Paulo/);
 assert.match(src,/proar_lifecycle_followup_view\(\$1\)/);assert.match(src,/proar_lifecycle_candidates\(\$1\)/);
 assert.doesNotMatch(src,/export async function POST|INSERT INTO|UPDATE proar_|dispatchEvolutionJob/);
 assert.match(src,/LIMIT 100/);
});
