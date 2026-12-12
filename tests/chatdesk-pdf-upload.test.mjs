import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";
import {test} from "node:test";
import {completeChatSend} from "../lib/chatdesk-delivery.ts";

test("envio de PDF revisado usa transporte simulado e a repetição conserva o ID",async()=>{
 const source=await readFile(new URL("../app/api/atendimento/midia/route.ts",import.meta.url),"utf8");
 const calls=[];
 let chat={messages:[]};
 const sandbox={File,Buffer,createHash,Object,Date,NextResponse:{json:(data,init)=>({...data,status:init.status})},
   chatAccess:()=>({companyId:"fixture",actor:{}}),assertActiveWhatsAppCompany:async()=>{},
   evolutionConnection:async()=>({config:{instance:"fixture"}}),completeChatSend,
   changeChat:async(company,phone,update)=>{assert.equal(company,"fixture");const updated=update(chat);if(updated)chat=updated;return {changed:Boolean(updated),chat};},
   applyChatCommand:(old,actor,action)=>old.messages.some(m=>m.id===action.requestId)?{replay:true}:{chat:{messages:[...old.messages,{id:action.requestId,direction:"out",text:action.text}]}},
   evolutionRequestWithConfig:async(config,path,payload)=>{calls.push({config,path,payload});return {key:{id:"fixture-pdf"}}}
 };
 vm.runInNewContext(stripTypeScriptTypes(source.replace(/^import .*$/gm,"").replace("export async function POST","async function POST")),sandbox);
 const submit=async (content,requestId="00000000-0000-4000-8000-000000000001",name="proposta.pdf",type="application/pdf")=>{
   const form=new FormData();
   form.set("file",new File([content],name,{type}));
   form.set("phone","5517999990000");form.set("requestId",requestId);
   return sandbox.POST({headers:new Headers({"content-length":"500","sec-fetch-site":"same-origin",origin:"https://fixture.invalid"}),nextUrl:new URL("https://fixture.invalid"),formData:async()=>form});
 };
 assert.equal((await submit("texto fictício")).status,400);
 assert.equal(chat.messages.length,0);
 const content="%PDF-1.7 documento fictício";
 assert.equal((await submit(content)).accepted,true);
 assert.equal((await submit(content)).accepted,true);
 assert.equal(calls.length,1);assert.equal(chat.messages.length,1);
 assert.equal(calls[0].path,"message/sendMedia");
 assert.equal(calls[0].payload.mediatype,"document");assert.equal(calls[0].payload.fileName,"proposta.pdf");
 assert.equal(Buffer.from(calls[0].payload.media,"base64").toString(),content);
 assert.equal(chat.messages[0].mediaKind,"documento");
 assert.equal(chat.messages[0].providerMessageId,"fixture-pdf");
 const revised=content+" revisão 2";
 const conflict=await submit(revised);
 assert.equal(conflict.status,409);
 assert.equal(conflict.accepted,false);
 assert.equal(calls.length,1);
 assert.equal((await submit(revised,"00000000-0000-4000-8000-000000000002")).accepted,true);
 assert.equal(calls.length,2);
 assert.equal(Buffer.from(calls[1].payload.media,"base64").toString(),revised);
 delete chat.messages[0].mediaFingerprint;
 assert.equal((await submit(content)).status,409);
 assert.equal(calls.length,2);
 const video=Buffer.from("000000186674797069736f6d0000020069736f6d69736f32","hex");
 const videoId="00000000-0000-4000-8000-000000000003";
 assert.equal((await submit(video,videoId,"visita.mp4","video/mp4")).accepted,true);
 assert.equal((await submit(video,videoId,"visita.mp4","video/mp4")).accepted,true);
 assert.equal(calls.length,3);
 assert.equal(calls[2].payload.mediatype,"video");
 assert.equal(calls[2].payload.mimetype,"video/mp4");
 assert.equal(calls[2].payload.fileName,"visita.mp4");
 assert.deepEqual(Buffer.from(calls[2].payload.media,"base64"),video);
 assert.equal(chat.messages[2].mediaKind,"vídeo");
});
