import assert from "node:assert/strict";
import {test} from "node:test";
import {matchesWhatsAppImage,maxWhatsAppCaption,whatsAppMediaCaption} from "../lib/chatdesk-whatsapp-image.ts";
import {localProspectImageKey} from "../lib/chatdesk-prospect-image-local.ts";
test("imagens WhatsApp validam o formato real e rejeitam formatos ativos/mal rotulados",()=>{
 const png=Uint8Array.from([137,80,78,71,13,10,26,10]),jpeg=Uint8Array.from([255,216,255,226]);
 assert.equal(matchesWhatsAppImage("image/png",png),true);
 assert.equal(matchesWhatsAppImage("image/jpeg",jpeg),true);
 assert.equal(matchesWhatsAppImage("image/svg+xml",png),false);
 assert.equal(matchesWhatsAppImage("image/png",jpeg),false);
 assert.equal(matchesWhatsAppImage("image/png",png.slice(0,4)),false);
});
test("legenda é opcional, limitada e restrita a imagem",()=>{
 assert.equal(whatsAppMediaCaption(null,false),"");
 assert.equal(whatsAppMediaCaption(" Arte da PolarTech ",true),"Arte da PolarTech");
 assert.equal(whatsAppMediaCaption("a".repeat(maxWhatsAppCaption),true).length,maxWhatsAppCaption);
 assert.throws(()=>whatsAppMediaCaption("a".repeat(maxWhatsAppCaption+1),true));
 assert.throws(()=>whatsAppMediaCaption("Não anexar no áudio",false));
});
test("chaves locais isolam arte por empresa, operador e rascunho",()=>{
 const keys=[["A","B","C"],["A","B","D"],["A","C","C"],["D","B","C"]].map(fields=>localProspectImageKey(...fields));
 assert.equal(new Set(keys).size,keys.length);
});
