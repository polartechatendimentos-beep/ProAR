import assert from "node:assert/strict";
import {test} from "node:test";
import {audioDurationLabel} from "../lib/chatdesk-audio-preview.ts";

test("duração usa metadados quando válidos", () => {
  assert.equal(audioDurationLabel(65, 70), "1:05");
  assert.equal(audioDurationLabel(0.4, null), "0:01");
});

test("gravações com metadados incompletos usam a duração medida", () => {
  assert.equal(audioDurationLabel(Infinity, 12.2), "0:12");
  assert.equal(audioDurationLabel(NaN, 120), "2:00");
  assert.equal(audioDurationLabel(null, null), null);
});
