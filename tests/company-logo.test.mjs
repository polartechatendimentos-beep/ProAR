import test from "node:test";
import assert from "node:assert/strict";
import { parseImageDataUrl, companyLogoUrl } from "../lib/company-logo.ts";

test("logomarca em data URL vira bytes e URL estável por conteúdo", () => {
  const png = "data:image/png;base64," + Buffer.from("logo").toString("base64");
  const parsed = parseImageDataUrl(png);
  assert.equal(parsed.mime, "image/png");
  assert.equal(parsed.bytes.toString(), "logo");
  assert.equal(parseImageDataUrl("https://x/logo.png"), null);
  assert.equal(parseImageDataUrl("data:text/html;base64,PGgxPg=="), null);
  const a = companyLogoUrl("polartech", png), b = companyLogoUrl("polartech", png + "AA");
  assert.match(a, /^\/api\/company-logo\?slug=polartech&v=[0-9a-f]{16}$/);
  assert.notEqual(a, b);
});
