import { test } from "node:test";
import assert from "node:assert/strict";
import { executionEvidence, reportCompany, validateReportAttachments, optionalSchedule } from "../lib/report-evidence.ts";

const start = "2026-01-01T08:00:00Z";
const end = "2026-01-01T09:05:09Z";
const now = Date.parse(end);
test("calculates duration from actual timestamps", () => {
  assert.equal(executionEvidence(start, end, now)?.duration, "01:05:09");
});
test("rejects missing, invalid, reversed and future timestamps", () => {
  for (const [a,b] of [[undefined,end],[start,undefined],["invalid",end],[end,start],[start,"2026-01-02T00:00:00Z"]]) {
    assert.equal(executionEvidence(a,b,now), null);
  }
});
test("supports long execution duration", () => {
  assert.equal(executionEvidence(start,"2026-01-02T09:00:00Z",Date.parse("2026-01-03"))?.duration,"25:00:00");
});
test("restricts reports to authenticated tenant", () => {
  assert.equal(reportCompany(7),7);
  assert.equal(reportCompany(7,"7"),7);
  for (const value of [undefined,0,-1,NaN,1.2,"7"]) assert.equal(reportCompany(value),null);
  for (const value of [8,"8","", "07"]) assert.equal(reportCompany(7,value),null);
});

test("missing evidence is empty, never approved automatically", () => {
  assert.deepEqual(validateReportAttachments(undefined, undefined, undefined), { checklist: {}, fotosAntes: [], fotosDepois: [] });
});
test("preserves explicitly unchecked items and submitted photos", () => {
  assert.deepEqual(validateReportAttachments({ filtro: false, dreno: true }, ["before.jpg"], ["after.jpg"]), {
    checklist: { filtro: false, dreno: true }, fotosAntes: ["before.jpg"], fotosDepois: ["after.jpg"]
  });
});
test("rejects malformed checklist values and photo collections", () => {
  for (const checks of [[], "yes", { filtro: "true" }, { filtro: 1 }, { "": true }]) assert.equal(validateReportAttachments(checks, [], []), null);
  for (const photos of ["photo", [null], [""], [42], {}]) {
    assert.equal(validateReportAttachments({}, photos, []), null);
    assert.equal(validateReportAttachments({}, [], photos), null);
  }
});
test("optional schedule never invents a timestamp", () => {
  assert.equal(optionalSchedule(undefined), null);
  assert.equal(optionalSchedule(""), null);
  assert.equal(optionalSchedule("invalid"), undefined);
  assert.equal(optionalSchedule(123), undefined);
  assert.equal(optionalSchedule(start)?.toISOString(), "2026-01-01T08:00:00.000Z");
});
