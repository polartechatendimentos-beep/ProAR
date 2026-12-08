import assert from "node:assert/strict";
import {test} from "node:test";
import {receivedMedia} from "../lib/chatdesk-received-media.ts";
const jid="5517999990000@s.whatsapp.net";
const id="TEST-MEDIA-1";
test("permite fotos, áudios, vídeos e PDF com formato compatível",()=>{
  for (const [mime,kind,header] of [["image/jpeg","foto","ffd8ff"],["audio/ogg","áudio","4f676753"],["video/mp4","vídeo","0000001866747970"],["application/pdf","documento","255044462d"]]) {
    const bytes=Buffer.concat([Buffer.from(header,"hex"),Buffer.alloc(15)]);
    const result=receivedMedia({mimetype:mime,base64:bytes.toString("base64"),key:{id,remoteJid:jid,fromMe:false}},{id,jid,kind});
    assert.equal(result?.mime,mime);
    assert.deepEqual(result?.bytes,Uint8Array.from(bytes));
  }
});
test("recusa formato incompatível, outra conversa, outro ID, saída e arquivo excessivo",()=>{
  const identity={id,jid,kind:"documento"};
  const payload={mimetype:"application/pdf",base64:Buffer.from("%PDF-1.7 fake").toString("base64"),key:{id,remoteJid:jid}};
  for (const invalid of [{...payload,key:{id:"OTHER"}},{...payload,key:{remoteJid:"other"}},{...payload,key:{fromMe:true}},{...payload,mimetype:"text/html"},{...payload,base64:"A".repeat(5_400_000)},{...payload,base64:Buffer.from("conteudo falso").toString("base64")}]) assert.equal(receivedMedia(invalid,identity),null);
});
