import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {historyEntry,readWhatsAppHistory,readWhatsAppHistoryFile,whatsAppHistoryPage,whatsAppPhone,whatsAppGroup,whatsAppMessageId,WhatsAppHistoryError} from "../lib/chatdesk-whatsapp-history.ts";
import {mergeWhatsAppHistory} from "../lib/chatdesk-history-merge.ts";

const config={base:new URL("https://provider.example/"),key:"test-key",instance:"tenant-fixture"};
const chat="5517999990001@s.whatsapp.net",foreign="5517999990002@s.whatsapp.net";
const at=1700000000;
const snap=1700080000;
function row(id,remoteJid,message,extra={},fromMe=false){return {key:{id,remoteJid,fromMe,...extra},message,messageTimestamp:at,pushName:"Pessoa fictícia"};}
const fixture={imageMessage:{caption:"Foto de teste",fileLength:100,fileName:"etiqueta.png",url:"https://not-the-provider.example/dont-use"}};
const json=body=>Response.json(body);

test("historical messages require an exact contact linkage, include direct and verified alternate numbers, and omit private temporary media",()=>{
 assert.equal(historyEntry(row("1",foreign,fixture),chat),null);
 assert.equal(historyEntry(row("2","12345678901@lid",fixture),chat),null);
 assert.equal(historyEntry(row("3","12345678901@lid",fixture,{remoteJidAlt:chat}),chat).message.mediaKind,"foto");
 assert.equal(historyEntry(row("4",chat,{viewOnceMessageV2:{message:fixture}}),chat),null);
 assert.equal(historyEntry(row("5",chat,{ephemeralMessage:{message:fixture}}),chat),null);
 assert.equal(historyEntry(row("6",chat,{imageMessage:{viewOnce:true}}),chat),null);
 assert.equal(historyEntry(row("7",chat,{audioMessage:{contextInfo:{expiration:60}}}),chat),null);
 assert.equal(historyEntry(row("8",chat,{ptvMessage:{}}),chat),null);
 assert.equal(historyEntry(row("9",chat,{ptvMessage:{fileLength:300}}),chat).message.mediaKind,"vídeo");
 assert.equal(whatsAppHistoryPage("0"),null);
 assert.equal(whatsAppHistoryPage("10001"),null);
});

test("historic pages use a pinned time, bound provider and whitelist output even when the provider returns a foreign conversation",async()=>{
 const calls=[];
 const fetch=async(url,init)=>{calls.push({url:String(url),...init,body:JSON.parse(init.body)});return json({messages:{currentPage:2,pages:3,records:[row("2",chat,fixture),row("3",foreign,{conversation:"conteúdo proibido"})]}});};
 const result=await readWhatsAppHistory(config,chat,2,snap,"principal",fetch);
 assert.equal(calls[0].body.where.key.remoteJid,chat);
 assert.equal(calls[0].body.where.messageTimestamp.lte,new Date(snap*1000).toISOString());
 assert.equal(calls[0].url,"https://provider.example/chat/findMessages/tenant-fixture");
 assert.equal(calls[0].redirect,"error");
 assert.equal(result.messages.length,1);assert.equal(result.nextPage,null);
 assert.doesNotMatch(JSON.stringify(result),/conteúdo proibido|dont-use|test-key/);
 const next=await readWhatsAppHistory(config,chat,1,snap,"alternativo",async(_,req)=>{
   assert.deepEqual(JSON.parse(req.body).where.key,{remoteJidAlt:chat});
   return json({messages:{currentPage:1,pages:2,records:[row("4","12345678901@lid",fixture,{remoteJidAlt:chat})]}});
 });
 assert.equal(next.nextPage,2);
 assert.equal(next.messages[0].id,"4");
});

test("media lookup proves identity before downloading and validates file bytes",async()=>{
 const calls=[];
 const file=Buffer.from([137,80,78,71,13,10,26,10,1,0,0,0]);
 const fetch=async(url,init)=>{
  calls.push({url:String(url),body:JSON.parse(init.body),redirect:init.redirect});
  return String(url).includes("findMessages")?json({messages:{records:[row("photoId",chat,fixture)]}}):json({mimetype:"image/png",base64:file.toString("base64")});
 };
 const actual=await readWhatsAppHistoryFile(config,chat,"photoId","in",fetch);
 assert.equal(actual.mime,"image/png");assert.deepEqual(actual.bytes,file);assert.equal(actual.filename,"etiqueta.png");
 assert.deepEqual(calls[1].body,{message:{key:{id:"photoId",remoteJid:chat,fromMe:false}},convertToMp4:false});
 assert.ok(calls.every(c=>c.url.startsWith("https://provider.example/")&&c.redirect==="error"));
 for(const bad of [
  {base64:Buffer.from("<html>script</html>").toString("base64"),mimetype:"image/png"},
  {base64:file.toString("base64"),mimetype:"image/svg+xml"},
  {base64:file.toString("base64"),mimetype:"image/png",key:{remoteJid:foreign}},
 ]){
  await assert.rejects(readWhatsAppHistoryFile(config,chat,"photoId","in",async url=>String(url).includes("findMessages")?json({messages:{records:[row("photoId",chat,fixture)]}}):json(bad)),e=>e.status===415);
 }
 const foreignCalls=[];
 await assert.rejects(readWhatsAppHistoryFile(config,chat,"photoId","in",async url=>{foreignCalls.push(String(url));return json({messages:{records:[row("photoId",foreign,fixture)]}});}),e=>e.status===404);
 assert.ok(foreignCalls.every(path=>path.includes("findMessages")));
});

test("merge enriches original media but keeps OS, internal notes and confirmed delivery local",()=>{
 const curr={id:"local",direction:"out",at:new Date(at*1000).toISOString(),text:"Mensagem atual",deliveryStatus:"read",providerMessageId:"remote"};
 const note={id:"n",direction:"note",at:curr.at,text:"Privado"};
 const old={id:"old",direction:"in",at:"2023-01-01T00:00:00.000Z",text:"Antigo"};
 const out={...curr,id:"remote",text:"Outra versão",deliveryStatus:undefined,mediaKind:"foto",mediaFileName:"etiqueta.jpg"};
 const result=mergeWhatsAppHistory([curr,note],[old,out,old]);
 assert.deepEqual(result.map(x=>x.id),["old","local","n"]);
 assert.equal(result[1].text,curr.text);
 assert.equal(result[1].deliveryStatus,"read");
 assert.equal(result[1].mediaFileName,"etiqueta.jpg");
 assert.equal(curr.mediaFileName,undefined);
});

test("the new route authorizes the tenant and conversation before use, with no external send, AI, or storage mutation",()=>{
 const source=readFileSync(new URL("../app/api/atendimento/whatsapp-historico/route.ts",import.meta.url),"utf8");
 const i=source.indexOf("const conn=await evolutionConnection");
 const guard=source.slice(0,i);
 assert.match(guard,/chatAccess\(req\)/);
 assert.match(guard,/assertActiveWhatsAppCompany\(access.companyId\)/);
 assert.match(guard,/readChat\(access.companyId,phone\)[\s\S]*!canReadChat\(access.actor,chat\)/);
 assert.match(guard,/!access.actor.admin/);
 assert.match(source,/Cache-Control":"private, no-store"/);
 assert.doesNotMatch(source,/changeChat|dispatchEvolution|OpenAI|export async function POST/);
});

test("in the actual handler, rejected phones and group access do not contact the provider",async()=>{
 const source=readFileSync(new URL("../app/api/atendimento/whatsapp-historico/route.ts",import.meta.url),"utf8");
 const body=stripTypeScriptTypes(source).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const tenant="empresa-a",phone="5517999990001";
 let mode="allowed",company=tenant,admin=false,calls=[];
 const handler=runInNewContext(body+"\nGET",{
  whatsAppHistoryPage,whatsAppPhone,whatsAppGroup,whatsAppMessageId,WhatsAppHistoryError,
  NextResponse:{json:(body,options)=>({body,...options})},
  chatAccess:()=>mode==="signedOut"?null:{companyId:tenant,actor:{admin}},
  assertActiveWhatsAppCompany:async cid=>assert.equal(cid,tenant),
  readChat:async(cid,p)=>({companyId:company,phone:p}),
  canReadChat:()=>mode!=="readonlyDenied",
  evolutionConnection:async cid=>{calls.push(cid);return {config};},
  readWhatsAppHistory:async(_connection,jid)=>{calls.push(jid);return {messages:[],nextPage:null};},
 });
 const get=(query)=>handler({nextUrl:new URL("https://proar.example/"+query)});
 mode="signedOut";assert.equal((await get("?phone="+phone)).status,403);
 mode="readonlyDenied";assert.equal((await get("?phone="+phone)).status,404);
 mode="allowed";company="outra-empresa";assert.equal((await get("?phone="+phone)).status,404);
 company=tenant;assert.equal((await get("?group=1234567890@g.us")).status,404);
 assert.equal((await get("?phone="+phone+"&file=invalid%3F&direction=in")).status,400);
 assert.equal(calls.length,0);
 assert.equal((await get("?phone="+phone)).status,200);
 assert.deepEqual(calls,[tenant,phone+"@s.whatsapp.net"]);calls=[];
 admin=true;assert.equal((await get("?group=1234567890@g.us")).status,200);
 assert.deepEqual(calls,[tenant,"1234567890@g.us"]);
});
