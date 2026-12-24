import test from "node:test";
import assert from "node:assert/strict";
import {findWhatsAppTextQuote} from "../lib/whatsapp-history-media.ts";
const config={instance:"number-two",base:new URL("https://provider.example/"),key:"fixture"};
const phone="5517999991111",at=Math.floor(Date.now()/1000)-50;
const message={id:"q-1",direction:"in",at:new Date(at*1000).toISOString(),text:"Original"};
const row={key:{id:"q-1",fromMe:false,remoteJid:phone+"@s.whatsapp.net"},messageTimestamp:at,message:{conversation:"Original"}};
const fetchRows=(rows,total=rows.length)=>async(url,options)=>{assert.match(String(url),/findMessages\/number-two$/);assert.equal(options.headers.apikey,"fixture");assert.equal(JSON.parse(options.body).where.key.id,"q-1");return Response.json({messages:{total,records:rows}});};
test("quoted text comes from verified provider record, not mutable UI data",async()=>{
 const quote=await findWhatsAppTextQuote(config,phone,{...message,text:"modified UI"},fetchRows([row]));
 assert.deepEqual(quote,{key:row.key,message:row.message});
});
test("refuses quote from another phone, direction, instance result ambiguity or stale timestamp",async()=>{
 for(const list of [[{...row,key:{...row.key,remoteJid:"5517988881111@s.whatsapp.net"}}],[{...row,key:{...row.key,fromMe:true}}],[row,row],[{...row,messageTimestamp:at-3}],[{...row,message:{imageMessage:{caption:"Not text"}}}]]){
  await assert.rejects(findWhatsAppTextQuote(config,phone,message,fetchRows(list)));
 }
});
