import test from "node:test";
import assert from "node:assert/strict";
import {appendChatPhotos} from "../lib/chatdesk-media-upload.ts";

test("adicionar fotos conserva a ordem revisada e os IDs de envio existentes", () => {
  const photo = name => new File(["fixture"], name, {type:"image/jpeg"});
  const original = appendChatPhotos([], [photo("antes.jpg"), photo("depois.jpg")]).reverse();
  const next = appendChatPhotos(original, [photo("detalhe.jpg")]);
  assert.deepEqual(next.map(item => item.file.name), ["depois.jpg","antes.jpg","detalhe.jpg"]);
  assert.deepEqual(next.slice(0,2),original);
  assert.equal(new Set(next.map(item=>item.requestId)).size,3);
  const ten = appendChatPhotos(next,Array.from({length:7},()=>photo("outra.jpg")));
  assert.throws(()=>appendChatPhotos(ten,[photo("extra.jpg")]),/até 10/);
  assert.throws(()=>appendChatPhotos(original,[new File(["x"],"arquivo.pdf",{type:"application/pdf"})]),/JPG ou PNG/);
  assert.equal(original.length,2);
});
