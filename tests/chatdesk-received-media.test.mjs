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

test("anexo do grupo exige mensagem com identidade e tipo correspondentes",async()=>{
 const {groupAttachmentKey}=await import("../lib/chatdesk-events.ts");
 const group="123456@g.us";
 const key={id,remoteJid:group,fromMe:true,participant:"5517999990000@s.whatsapp.net"};
 const message={documentWithCaptionMessage:{message:{documentMessage:{fileName:"visita.pdf"}}}};
 assert.deepEqual(groupAttachmentKey([{key,message}],group,id),{key,kind:"documento",mediaFileName:"visita.pdf"});
 for(const row of [{key:{...key,id:"outra"},message},{key:{...key,remoteJid:"999999@g.us"},message},{key,message:{viewOnceMessage:{message}}}])
   assert.equal(groupAttachmentKey([row],group,id),null);
 const payload={key,mimetype:"application/pdf",base64:Buffer.from("%PDF-1.7 exemplo").toString("base64")};
 assert.ok(receivedMedia(payload,{id,jid:group,fromMe:true,kind:"documento"}));
 assert.equal(receivedMedia(payload,{id,jid:group,fromMe:false,kind:"documento"}),null);
});

test("mídia individual usa o ID observado no WhatsApp Web ou o ID da aceitação do envio",async()=>{
 const {attachmentProviderId}=await import("../lib/chatdesk-message-evidence.ts");
 const {parseEvolutionOutbound}=await import("../lib/chatdesk-events.ts");
 const event={instance:"fixture",event:"messages.upsert",data:{key:{id,fromMe:true,remoteJid:jid},messageTimestamp:1700000000,message:{audioMessage:{}}}};
 const [observed]=parseEvolutionOutbound(event,"fixture");
 assert.deepEqual(parseEvolutionOutbound(event,"outra"),[]);
 const message={...observed,direction:"out",providerMessageId:observed.id};
 assert.equal(attachmentProviderId(message),id);
 assert.equal(attachmentProviderId({...message,id:"rascunho-local"}),id);
 assert.equal(attachmentProviderId({...message,direction:"in",providerMessageId:undefined}),id);
 for(const patch of [{direction:"note"},{direction:"event"},{providerMessageId:undefined},{mediaKind:undefined}])
   assert.equal(attachmentProviderId({...message,...patch}),undefined);
});

test("abre o anexo do dispositivo vinculado e confere conversa, ID e direção", () => {
  const device = jid.replace("@", ":2@");
  const other = "5517999990001@s.whatsapp.net";
  const payload = {mimetype: "application/pdf", base64: Buffer.from("%PDF-1.7 exemplo").toString("base64")};
  for (const fromMe of [true, false]) {
    const identity = {id, jid, fromMe, kind: "documento"};
    const open = key => receivedMedia({...payload, key: {id, fromMe, ...key}}, identity);
    assert.ok(open({remoteJid: device}));
    assert.ok(open({remoteJid: "12345:1@lid", remoteJidAlt: device}));
    for (const key of [
      {remoteJid: device, remoteJidAlt: other},
      {remoteJid: other}, {remoteJidAlt: other},
      {remoteJid: "12345@lid"}, {remoteJid: "12345@g.us", remoteJidAlt: jid},
      {remoteJid: device, id: "outro"}, {remoteJid: device, fromMe: !fromMe},
    ]) assert.equal(open(key), null);
  }
});
