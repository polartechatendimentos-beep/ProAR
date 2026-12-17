import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../app/os-list-responsive.css", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");

test("tabela de OS cabe em notebook: Revisão sai até 1500 px e as ações ficam fixas à direita", () => {
  // A 6ª coluna é Revisão e a última é Ações rápidas.
  assert.match(page, /<th>ORDEM<\/th><th>CLIENTE \/ LOCAL<\/th><th>SERVIÇO<\/th><th>PRIORIDADE<\/th><th>DATA \/ HORÁRIO<\/th><th>REVISÃO<\/th><th>TÉCNICO<\/th><th>SITUAÇÃO<\/th><th>AÇÕES RÁPIDAS<\/th>/);
  const block = css.slice(css.indexOf("@media (min-width:901px) and (max-width:1500px){"));
  assert.ok(block.length > 0);
  assert.match(block, /\.os-desktop-list table\{min-width:0\}/);
  assert.match(block, /\.os-desktop-list :is\(th,td\):nth-child\(6\)\{display:none\}/);
  assert.match(css, /\.os-desktop-list :is\(th,td\):last-child\{position:sticky;right:0;z-index:2\}/);
});
