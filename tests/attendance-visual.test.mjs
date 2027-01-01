import assert from "node:assert/strict";
import test from "node:test";
import { attendanceAvatar, attendanceTone, attendancePreviewText } from "../app/atendimento/attendance-visual.ts";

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

test("queue initials normalize decomposed accents and ignore emoji/punctuation", () => {
 assert.equal(attendanceAvatar("🥶 A\u0301NDREA", "a").initials, "Á");
 assert.equal(attendanceAvatar("❄️ ANDRÉA", "b").initials, "A");
 assert.equal(attendanceAvatar("👩‍🔧 ...", "c").initials, "?");
 assert.equal(attendanceAvatar("𐐀 Braga", "d").initials, "𐐀B");
});
test("only corroborated local operator signature is removed from normal preview", () => {
 const text="*Tiago Viana - Polartech ❄️:*\nOlá! Em que posso ajudar?";
 const message={direction:"out",actor:"tiago.viana",status:"accepted",text};
 assert.equal(attendancePreviewText(message),"Olá! Em que posso ajudar?");
 assert.equal(message.text,text);
 for(const changed of [{direction:"in"},{direction:"note"},{direction:"event"},{actor:"outro"},{actor:undefined},{status:undefined},{assistantReplyKey:"greeting"},{assistantNudge:true},{text:text.replace("Polartech","Outra empresa")},{text:text.replace(":*\n",":* ")},{text:"Texto\n"+text}]) {
   const original={...message,...changed};assert.equal(attendancePreviewText(original),original.text);
 }
 assert.equal(attendancePreviewText({...message,text:"*Tiago Viana - Polartech ❄️:*\n "}),"*Tiago Viana - Polartech ❄️:*\n ");
});
