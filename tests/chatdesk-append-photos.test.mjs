import test from "node:test";
import assert from "node:assert/strict";
import {reducedChatPhotoEntry,chatMediaSelectionIssue,chatMediaTypes,mediaUploadLimit,appendChatPhotos,sendChatMediaInOrder} from "../lib/chatdesk-media-upload.ts";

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

test("interrupção identifica o arquivo sem confirmação e a retomada conserva as chaves restantes", async () => {
  const selected = appendChatPhotos([], ["antes.jpg","etiqueta.jpg","depois.jpg"].map(name => new File(["teste"],name,{type:"image/jpeg"})));
  const pending = [...selected], accepted = [], calls = [];
  function record(entry) {
    accepted.push(entry.file.name);
    pending.splice(pending.indexOf(entry),1);
  }
  const partial = await sendChatMediaInOrder([...pending], async entry => {
    calls.push(entry.requestId);
    if (entry === selected[1]) throw new Error("Transporte fictício interrompido");
    return {accepted:true,message:"ok"};
  },record,()=>true);
  assert.equal(partial.sent,1);
  assert.equal(partial.fileName,"etiqueta.jpg");
  assert.deepEqual(accepted,["antes.jpg"]);
  assert.deepEqual(pending,selected.slice(1));
  const resumed = await sendChatMediaInOrder([...pending],async entry => {
    calls.push(entry.requestId);
    return {accepted:true,message:"ok"};
  },record,()=>true);
  assert.equal(resumed.sent,2);
  assert.deepEqual(calls,[selected[0].requestId,selected[1].requestId,selected[1].requestId,selected[2].requestId]);
  assert.deepEqual(accepted,selected.map(entry=>entry.file.name));
});

test("seleção identifica o arquivo inválido e admite fotos grandes para redução local",()=>{
  const fixture = (name,type,size) => new File([new Uint8Array(size)],name,{type});
  for (const type of chatMediaTypes) assert.equal(chatMediaSelectionIssue([fixture("válido",type,1)]),"");
  assert.match(chatMediaSelectionIssue([fixture("planilha.xlsx","application/octet-stream",1)]),/planilha.xlsx.*incompatível/);
  assert.equal(chatMediaSelectionIssue([fixture("limite.pdf","application/pdf",mediaUploadLimit)]),"");
  assert.match(chatMediaSelectionIssue([fixture("grande.pdf","application/pdf",mediaUploadLimit+1)]),/grande.pdf.*4 MB/);
  const largePhoto=fixture("reduzir.jpg","image/jpeg",mediaUploadLimit+1);
  const selection=appendChatPhotos([], [largePhoto]);
  assert.throws(()=>appendChatPhotos(selection,[fixture("vazia.png","image/png",0)]),/vazia.png.*vazio/);
  assert.equal(selection[0].file,largePhoto);
});

test("redução mantém a foto original e sua chave para restauração antes do envio", async t => {
  let closed = 0;
  const bitmap = {width:3200,height:2400,close:()=>closed++};
  const oldBitmap=Object.getOwnPropertyDescriptor(globalThis,"createImageBitmap");
  const oldDocument=Object.getOwnPropertyDescriptor(globalThis,"document");
  t.after(()=>{
    if(oldBitmap) Object.defineProperty(globalThis,"createImageBitmap",oldBitmap); else delete globalThis.createImageBitmap;
    if(oldDocument) Object.defineProperty(globalThis,"document",oldDocument); else delete globalThis.document;
  });
  globalThis.createImageBitmap=async()=>bitmap;
  const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toBlob:done=>done(new Blob(["fixture"],{type:"image/jpeg"}))};
  globalThis.document={createElement:()=>canvas};
  const source = new File([new Uint8Array(4_000_001)],"etiqueta.png",{type:"image/png"});
  const original = {file:source,requestId:"foto-original"};
  const reduced = await reducedChatPhotoEntry(original);
  assert.deepEqual([canvas.width,canvas.height,closed],[1600,1200,1]);
  assert.equal(reduced.file.name,"etiqueta-reduzida.jpg");
  assert.equal(reduced.file.type,"image/jpeg");
  assert.notEqual(reduced.requestId,original.requestId);
  assert.equal(reduced.original.file,source);
  assert.equal(reduced.original.requestId,original.requestId);
  assert.equal(reduced.original.file.size,4_000_001);
});
