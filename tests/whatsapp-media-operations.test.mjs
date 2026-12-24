import test from "node:test";
import assert from "node:assert/strict";
import {detectWhatsAppMedia,mediaCaption,whatsAppMediaPayload,safeMediaFilename} from "../lib/chatdesk-whatsapp-media.ts";
import {readFileSync} from "node:fs";
const bytes=(ascii)=>new Uint8Array(Buffer.from(ascii));
test("media signatures enforce format and 4 MB limit",()=>{
 assert.equal(detectWhatsAppMedia("audio/ogg",bytes("OggS12345678"),12),"áudio");
 assert.equal(detectWhatsAppMedia("audio/webm",new Uint8Array([26,69,223,163,0,0,0,0,0,0,0,0]),12),"áudio");
 assert.equal(detectWhatsAppMedia("audio/mp4",bytes("1234ftyp1234"),12),"áudio");
 assert.equal(detectWhatsAppMedia("video/mp4",bytes("1234ftyp1234"),12),"vídeo");
 assert.equal(detectWhatsAppMedia("application/pdf",bytes("%PDF-1234567"),12),"documento");
 assert.equal(detectWhatsAppMedia("application/pdf",bytes("<html>123456"),12),null);
 assert.equal(detectWhatsAppMedia("image/png",bytes("not an image"),12),null);
 assert.equal(detectWhatsAppMedia("audio/ogg",bytes("OggS12345678"),4000001),null);
});
test("voice note and document use correct provider operation",()=>{
 assert.deepEqual(whatsAppMediaPayload("5517999991111","áudio","audio/ogg","ZmFrZQ==","audio.ogg",""),{path:"message/sendWhatsAppAudio",body:{number:"5517999991111",audio:"ZmFrZQ=="}});
 assert.deepEqual(whatsAppMediaPayload("5517999991111","documento","application/pdf","ZmFrZQ==","os.pdf","Ordem"),{path:"message/sendMedia",body:{number:"5517999991111",media:"ZmFrZQ==",mediatype:"document",mimetype:"application/pdf",fileName:"os.pdf",caption:"Ordem"}});
 assert.throws(()=>whatsAppMediaPayload("invalid","áudio","audio/ogg","x","audio",""));
 assert.throws(()=>mediaCaption("legenda","áudio"));assert.equal(mediaCaption("  OS ","documento"),"OS");
 assert.equal(safeMediaFilename("../a.pdf","documento"),"..a.pdf");
});
test("voice capture limited to atendimento, uses preview before explicit send",()=>{
 const config=readFileSync(new URL("../next.config.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/atendimento/MediaUpload.tsx",import.meta.url),"utf8");
 const secondary=readFileSync(new URL("../app/atendimento/AdditionalWhatsAppInbox.tsx",import.meta.url),"utf8");
 const route=readFileSync(new URL("../app/api/atendimento/midia/route.ts",import.meta.url),"utf8");
 assert.match(config,/microphone=\(\)/);assert.match(config,/source: "\/atendimento"/);assert.match(config,/microphone=\(self\)/);assert.match(config,/media-src 'self' blob:/);
 assert.match(ui,/<audio src=\{preview\} controls/);assert.match(ui,/Cancelar gravação/);assert.match(ui,/data\.set\("channel",channel\)/);
 assert.match(secondary,/<MediaUpload[^>]*channel=\{channel\}/);
 assert.match(route,/extraEvolutionConfig\(access\.companyId,channel\)/);assert.match(route,/currentOrigin\.accountNumber!==origin\.accountNumber/);assert.match(route,/isWhatsAppContactBlocked/);
});
test("secondary conversation offers private notes, separate drafts and message search without crossing channel",()=>{
 const secondary=readFileSync(new URL("../app/atendimento/AdditionalWhatsAppInbox.tsx",import.meta.url),"utf8");
 assert.match(secondary,/note\?"note":"send"/);
 assert.match(secondary,/setNoteDraft/);assert.match(secondary,/Buscar nesta conversa/);assert.match(secondary,/Copiar texto/);
 const main=readFileSync(new URL("../app/api/atendimento/route.ts",import.meta.url),"utf8");
 const channel=readFileSync(new URL("../app/api/whatsapp/channels/\u005bchannel\u005d/route.ts",import.meta.url),"utf8");
 assert.match(main,/liveOrigin.accountNumber===origin.accountNumber/);assert.match(channel,/liveOrigin.accountNumber!==origin.accountNumber/);
});
