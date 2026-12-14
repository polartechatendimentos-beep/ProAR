import assert from "node:assert/strict";
import {test} from "node:test";
import {mailReadingParts} from "../lib/webmail-message-reading.ts";

test("signature image runs are collapsed without changing any original character",()=>{
 const msg="Boa tarde, segue a OS.\n\nDAA Eduardo [image: IFSP São José do Rio Preto]\n<https://sjp.ifsp.edu.br/> [image: YouTube] <https://www.youtube.com/c/ifspriopreto>\n[image: rede] <https://example.com>\nDiretoria Adjunta\nedu@example.com";
 const parts=mailReadingParts(msg);
 assert.deepEqual(parts.map(p=>p.kind),["text","references","text"]);
 assert.equal(parts[1].count,3);
 assert.equal(parts.map(p=>p.text).join(""),msg);
 assert.match(parts[2].text,/Diretoria Adjunta\nedu@example.com/);
});

test("ordinary URLs, standalone photos and prose stay visible",()=>{
 for (const text of [
  "Veja [image: atendimento] <https://example.com> e ligue amanhã.\n[image: orçamento] <https://example.net>",
  "Acesse <https://example.com> e <https://example.net> para baixar.",
  "[image: sem link]\n[image: outra imagem]",
  "[image: foo] <javascript:alert(1)> [image: bar] <javascript:alert(2)>",
  "",
 ]) assert.deepEqual(mailReadingParts(text),[{kind:"text",text}]);
});
