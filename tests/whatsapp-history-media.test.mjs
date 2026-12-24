import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEvolutionInbound,parseEvolutionOutbound} from '../lib/chatdesk-events.ts';
import {findWhatsAppAttachment,readWhatsAppHistory,legacyMediaPlaceholder} from '../lib/whatsapp-history-media.ts';
const config={instance:'channel-two',base:new URL('https://provider.example/'),key:'fixture'};
const phone='5517987654321',at=Math.floor(Date.now()/1000)-60;
const row=(overrides={})=>({key:{id:'media-1',remoteJid:phone+'@s.whatsapp.net',fromMe:false},messageTimestamp:at,message:{imageMessage:{caption:'Foto'}},...overrides});
const event=(r)=>({instance:config.instance,event:'MESSAGES_UPSERT',data:r});
const message={id:'media-1',at:new Date(at*1000).toISOString(),direction:'in',text:legacyMediaPlaceholder};
test('outgoing companion message retains content and direction, never inbound',()=>{
 const sent=row({key:{id:'sent',remoteJid:phone+'@s.whatsapp.net',fromMe:true},message:{deviceSentMessage:{message:{conversation:'Resposta pelo celular'}}}});
 assert.equal(parseEvolutionOutbound(event(sent),config.instance)[0].text,'Resposta pelo celular');
 assert.deepEqual(parseEvolutionInbound(event(sent),config.instance),[]);
});
test('captions and sticker type; view-once not unwrapped',()=>{
 const doc=row({message:{documentWithCaptionMessage:{message:{documentMessage:{fileName:'OS.pdf',caption:'Ordem'}}}}});
 const item=parseEvolutionInbound(event(doc),config.instance)[0];
 assert.equal(item.mediaFileName,'OS.pdf');assert.equal(item.text,'Ordem');assert.equal(item.mediaKind,'documento');
 assert.equal(parseEvolutionInbound(event(row({message:{stickerMessage:{}}})),config.instance)[0].mediaKind,'foto');
 assert.equal(parseEvolutionInbound(event(row({message:{viewOnceMessage:{message:{imageMessage:{}}}}})),config.instance)[0].mediaKind,undefined);
});
test('safe attachment requires exact unique provider record before fetching bytes',async()=>{
 let calls=[];
 const file=await findWhatsAppAttachment(config,phone,message,async(url,opts)=>{
 calls.push([String(url),JSON.parse(opts.body)]);assert.equal(opts.headers.apikey,'fixture');
 return Response.json(calls.length===1?{messages:{total:1,records:[row()]}}:{mimetype:'image/png',fileName:'foto.png',base64:Buffer.from('test fixture bytes').toString('base64')});
 });
 assert.equal(file.mime,'image/png');assert.equal(calls.length,2);assert.match(calls[0][0],/findMessages\/channel-two$/);
 for(const wrong of [{messages:{total:2,records:[row(),row()]}},{messages:{total:1,records:[row({key:{id:'media-1',remoteJid:'5517999990000@s.whatsapp.net',fromMe:false}})]}},{messages:{total:1,records:[row({messageTimestamp:at-5})]}}]){
 let count=0;await assert.rejects(findWhatsAppAttachment(config,phone,message,async()=>{count++;return Response.json(wrong);}),/Origem/);assert.equal(count,1);
 }
});
test('document HTML forced to download, no inline active content',async()=>{
 const doc=row({message:{documentMessage:{fileName:'x.html'}}});let count=0;
 const file=await findWhatsAppAttachment(config,phone,{...message,mediaKind:'documento'},async()=>Response.json(++count===1?{messages:{total:1,records:[doc]}}:{mimetype:'text/html',base64:Buffer.from('<html>fixture</html>').toString('base64')}));
 assert.equal(file.mime,'application/octet-stream');
});
test('provider history shows both directions; ignores foreign recipient and duplicates',async()=>{
 const sent=row({key:{id:'sent',remoteJid:phone+'@s.whatsapp.net',fromMe:true},message:{conversation:'enviada'}});
 const history=await readWhatsAppHistory(config,phone,1,async(url,opts)=>{assert.equal(JSON.parse(opts.body).where.key.remoteJid,phone+'@s.whatsapp.net');return Response.json({messages:{currentPage:1,pages:2,records:[row(),sent,sent,row({key:{id:'foreign',fromMe:false,remoteJid:'5517999990000@s.whatsapp.net'}})]}})});
 assert.deepEqual(history.items.map(m=>m.direction),['in','out']);assert.equal(history.hasMore,true);
});
