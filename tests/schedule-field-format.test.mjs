import test from "node:test";
import assert from "node:assert/strict";
import {displayScheduleValue,maskScheduleValue,parseScheduleValue} from "../lib/schedule-field-format.ts";
test("Brazilian date field displays DD/MM and emits canonical ISO, preserving leap dates",()=>{
 assert.equal(displayScheduleValue("2026-12-29","date"),"29/12/2026");
 for(const raw of ["29122026","29/12/2026","2026-12-29"])assert.equal(parseScheduleValue(maskScheduleValue(raw,"date"),"date"),"2026-12-29");
 assert.equal(parseScheduleValue("29/02/2028","date"),"2028-02-29");
 for(const raw of ["29/02/2026","12/29/2026","31/04/2026","12/12/",""])assert.equal(parseScheduleValue(raw,"date"),"");
});
test("24-hour display always rejects invalid times and partial input",()=>{
 assert.equal(displayScheduleValue("17:00","time"),"17:00");
 assert.equal(maskScheduleValue("1730","time"),"17:30");
 assert.equal(parseScheduleValue("00:00","time"),"00:00");
 assert.equal(parseScheduleValue("23:59","time"),"23:59");
 for(const raw of ["24:00","08:60","12:","9:00",""])assert.equal(parseScheduleValue(raw,"time"),"");
});
