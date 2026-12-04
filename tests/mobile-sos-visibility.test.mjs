import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Mobile remove o atalho de SOS e mantém o histórico da gestão", () => {
  const mobile = readFileSync(new URL("../components/ProARFieldMobile.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/FieldSupportPanel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(mobile, /showSosButton/);
  assert.doesNotMatch(panel, /sosButton|SOS • Pedir ajuda/);
  assert.match(panel, /SOS prioritários/);
  assert.match(panel, /save\("sos-ack",\{/);
});
