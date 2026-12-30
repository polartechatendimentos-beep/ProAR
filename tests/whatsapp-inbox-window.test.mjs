import test from 'node:test';
import assert from 'node:assert/strict';
import {readInboxWindow} from '../lib/whatsapp-inbox-window.ts';
const row=(phone,scope="2",name="Fictício")=>({phone,scope,name});
test('refresh revalidates the opened prefix, deduplicates and removes missing or out-of-channel records',async()=>{
 const calls=[];
 const pages={0:{items:[row('new'),row('same','2','Primeira'),row('foreign','principal')],hasMore:true,nextOffset:50,visibleSectors:['Geral']},50:{items:[row('same','2','Atualizada'),row('older')],hasMore:true,nextOffset:100,visibleSectors:['Geral']}};
 const result=await readInboxWindow(async offset=>{calls.push(offset);return pages[offset]},50,item=>item.scope==='2');
 assert.deepEqual(calls,[0,50]);
 assert.deepEqual(result.items.map(x=>[x.phone,x.name]),[['new','Fictício'],['same','Atualizada'],['older','Fictício']]);
 assert.equal(result.hasMore,true);assert.equal(result.nextOffset,100);assert.equal(result.throughOffset,50);
});
test('no more pages when the accessible queue shrinks',async()=>{
 const result=await readInboxWindow(async offset=>{assert.equal(offset,0);return {items:[],hasMore:false,nextOffset:0}},100,()=>true);
 assert.deepEqual(result.items,[]);assert.equal(result.hasMore,false);assert.equal(result.throughOffset,0);
});
test('reject non-progressing cursors and failed secondary page rather than showing stale rows',async()=>{
 await assert.rejects(readInboxWindow(async()=>({items:[],hasMore:true,nextOffset:0}),50,()=>true),/página inválida/);
 await assert.rejects(readInboxWindow(async offset=>{if(offset)throw Error('indisponível');return {items:[row('1')],hasMore:true,nextOffset:50}},50,()=>true),/indisponível/);
});
test('does not combine pages when the visible sectors changed between responses',async()=>{
 await assert.rejects(readInboxWindow(async offset=>({items:[row(String(offset))],hasMore:true,nextOffset:offset+50,visibleSectors:offset===0?['Geral','Comercial']:['Geral']}),50,()=>true),/Permissões da fila mudaram/);
});
