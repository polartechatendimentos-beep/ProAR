import test from "node:test";import assert from "node:assert/strict";
import {messageVisualKind,messageVisualLabel} from "../lib/chatdesk-message-visual.ts";
test("visual identity never infers provenance from the text or a contact label",()=>{
 assert.equal(messageVisualKind({direction:"out",actor:"operador"}),"outbound");
 assert.equal(messageVisualKind({direction:"out",actor:"local-assistant"}),"automation");
 assert.equal(messageVisualKind({direction:"out",assistantReplyKey:"welcome"}),"automation");
 assert.equal(messageVisualKind({direction:"in",actor:"local-assistant"}),"customer");
 assert.equal(messageVisualKind({direction:"note",assistantReplyKey:"welcome"}),"note");
 assert.equal(messageVisualLabel({direction:"event"}),"Registro");
});
