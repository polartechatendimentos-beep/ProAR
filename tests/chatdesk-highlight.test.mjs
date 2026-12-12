import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import vm from "node:vm";
import ts from "typescript";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {messageMatches, messagePreview} from "../lib/chatdesk-text-search.ts";

test("a fila e o nome do PDF preservam acentos, emoji e todas as ocorrências destacadas", async () => {
  const source = await readFile(new URL("../app/atendimento/MessageHighlight.tsx", import.meta.url),"utf8");
  const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}});
  const sandbox = {exports:{},require:createRequire(import.meta.url)};
  vm.runInNewContext(compiled.outputText,sandbox);
  const render = (text,query) => renderToStaticMarkup(createElement(sandbox.exports.MessageHighlight,{text,ranges:messageMatches(text,query)}));
  const name = "📎 Revisão & revisa\u0303o.pdf";
  const marked = "📎 <mark>Revisão</mark> &amp; <mark>revisa\u0303o</mark>.pdf";
  assert.equal(render(name,"revisao"),marked);
  const excerpt = messagePreview("a".repeat(80)+" "+name,"revisao");
  assert.ok(excerpt.startsWith("…"));
  assert.ok(render(excerpt,"revisao").endsWith(marked));
  assert.equal(render("Visita <confirmada>","outra"),"Visita &lt;confirmada&gt;");
});
