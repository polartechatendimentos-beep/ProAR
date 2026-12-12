import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {receivedMedia, receivedMediaLimit} from "../lib/chatdesk-received-media.ts";
import {groupAttachmentKey} from "../lib/chatdesk-events.ts";
import {attachmentProviderId} from "../lib/chatdesk-message-evidence.ts";
import {attachmentDisposition, attachmentDownloadName} from "../lib/chatdesk-attachment-name.ts";

test("baixa o arquivo da empresa com nome original pela rota individual e pela rota de grupo", async () => {
  const source = await readFile(new URL("../app/api/atendimento/anexo/route.ts", import.meta.url), "utf8");
  const phone = "5517999990000", group = "123456@g.us", id = "fixture";
  const fetched = [];
  const sandbox = {
    URL, AbortSignal, Response, receivedMedia, receivedMediaLimit, groupAttachmentKey, attachmentProviderId, attachmentDisposition,
    NextResponse: {json: (body, options) => Response.json(body, options)},
    chatAccess: req => req.access, assertActiveWhatsAppCompany: async () => {},
    evolutionConnection: async company => ({config: {key: company, instance: company, base: new URL("https://fixture.invalid/")}}),
    canReadChat: actor => actor.read,
    readChat: async company => ({messages: [{id, direction: "out", providerMessageId: "provider", mediaKind: "documento", mediaFileName: company+" revisão.pdf"}]}),
    evolutionRequestWithConfig: async config => ({messages: {records: [{key: {id, remoteJid: group, fromMe: false}, message: {documentMessage: {fileName: config.instance+" grupo.pdf"}}}]}}),
    boundedJson: response => response.json(),
    fetch: async (url, options) => {
      const key = JSON.parse(options.body).message.key;
      fetched.push([url.pathname, key.id]);
      return Response.json({key, mimetype: "application/pdf", base64: Buffer.from("%PDF-1.7 "+options.headers.apikey+" fixture").toString("base64")});
    },
  };
  vm.runInNewContext(stripTypeScriptTypes(source.replace(/^import .*$/gm, "").replace(/^export /gm, "")), sandbox);
  const get = (companyId, query, read = true, admin = false) => sandbox.GET({access: {companyId, actor: {read,admin}}, nextUrl: new URL("https://fixture.invalid/?id="+id+"&"+query)});
  assert.equal((await get("A","group="+group)).status,403);
  assert.equal((await get("A","phone="+phone,false)).status,404);
  assert.equal(fetched.length,0);
  for (const company of ["A","B"]) {
    for (const isGroup of [true,false]) {
      const response = await get(company,isGroup ? "group="+group : "phone="+phone,true,isGroup);
      assert.equal(response.status,200);
      assert.equal(attachmentDownloadName(response.headers.get("Content-Disposition")),company+(isGroup?" grupo.pdf":" revisão.pdf"));
      assert.equal(await response.text(),"%PDF-1.7 "+company+" fixture");
      assert.deepEqual(fetched.at(-1),["/chat/getBase64FromMediaMessage/"+company,isGroup?id:"provider"]);
    }
  }
});

test("download elimina caminhos e força a extensão do conteúdo verificado", () => {
  assert.equal(attachmentDownloadName(attachmentDisposition("../pasta/Laudo técnico.exe","pdf")),"Laudo técnico.pdf");
  assert.equal(attachmentDownloadName(attachmentDisposition(undefined,"ogg")),"anexo.ogg");
  assert.equal(attachmentDownloadName('attachment; filename="anexo.pdf"; filename*=UTF-8\x27\x27%ZZ'),"anexo.pdf");
});
