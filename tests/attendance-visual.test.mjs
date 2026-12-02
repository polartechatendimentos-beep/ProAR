import assert from "node:assert/strict";
import test from "node:test";
import { attendanceAvatar, attendanceTone } from "../app/atendimento/attendance-visual.ts";

test("attendance visual signals respect urgency, waiting boundaries and ownership", () => {
  const status = (waitingMinutes, urgent = false, waiting = true) => ({waitingMinutes, urgent, waiting});
  assert.equal(attendanceTone(status(59), "Novo contato"), "opportunity");
  assert.equal(attendanceTone(status(60), "Novo contato"), "waiting");
  assert.equal(attendanceTone(status(1440), "Em atendimento", "Ana"), "waiting");
  assert.equal(attendanceTone(status(1441), "Em atendimento", "Ana"), "critical");
  assert.equal(attendanceTone(status(10, true), "Orçamento"), "critical");
  assert.equal(attendanceTone(status(0, false, false), "Orçamento", "Ana"), "active");
  assert.equal(attendanceTone(status(0, false, false), "Orçamento"), "opportunity");
  assert.equal(attendanceTone(status(2400, true), "Concluído", "Ana"), "neutral");
});

test("avatar initials are legible and palette color remains stable for a renamed contact", () => {
  const key = "test-contact-1";
  assert.equal(attendanceAvatar("  Álvaro    Braga ", key).initials, "ÁB");
  assert.equal(attendanceAvatar("123", key).initials, "?");
  assert.equal(attendanceAvatar("Nova pessoa", key).hue, attendanceAvatar("Álvaro Braga", key).hue);
  assert.ok([0, 1, 2, 3, 4].includes(attendanceAvatar("Nome", key).hue));
});
