import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewChatRouting} from '../lib/chatdesk-local.ts';

const message=(id,direction,text,at)=>({id,direction,text,at});
const chat=(messages,extra={})=>({companyId:'test',phone:'5500000000000',name:'Cliente',sector:'Geral',stage:'Novo contato',assignee:'',revision:1,botPaused:false,optOut:false,messages,requests:[],updatedAt:'2026-12-12T10:20:00Z',...extra});
const initial=message('1','in','Meu ar está pingando','2026-12-12T10:00:00Z');
const question=message('2','out','É dentro ou fora?','2026-12-12T10:05:00Z');
const answer=message('3','in','Dentro','2026-12-12T10:10:00Z');

test('routing suggests known sector without mutating the conversation',()=>{
 const input=chat([message('1','in','Preciso de orçamento de instalação','2026-12-12T10:00:00Z')]);
 const snapshot=structuredClone(input);
 assert.equal(reviewChatRouting(input).sector,'Comercial');
 assert.equal(reviewChatRouting(input).kind,'suggested');
 assert.deepEqual(input,snapshot);
});
test('routing abstains when mixed, respects opt-out and prioritizes electrical risk',()=>{
 assert.equal(reviewChatRouting(chat([message('1','in','Preciso de boleto e orçamento','2026-12-12T10:00:00Z')])).kind,'mixed');
 assert.equal(reviewChatRouting(chat([message('1','in','Fumaça e boleto','2026-12-12T10:00:00Z')])).kind,'urgent');
 assert.equal(reviewChatRouting(chat([initial],{optOut:true})).kind,'blocked');
 assert.equal(reviewChatRouting(chat([message('1','in','Não quero mais receber mensagens','2026-12-12T10:00:00Z')])).kind,'blocked');
 assert.equal(reviewChatRouting(chat([initial],{stage:'Concluído'})).kind,'none');
});
test('short answer uses recent question context only, not stale or unanchored messages',()=>{
 const result=reviewChatRouting(chat([initial,question,answer]));
 assert.equal(result.kind,'context');
 assert.equal(result.sector,'Técnico');
 assert.equal(reviewChatRouting(chat([initial,answer])).kind,'none');
 assert.equal(reviewChatRouting(chat([initial,question,{...answer,at:'2026-12-12T11:10:00Z'}])).kind,'none');
 assert.equal(reviewChatRouting(chat([initial,question,{...answer,text:'Obrigado'}])).kind,'none');
 assert.equal(reviewChatRouting(chat([initial,question,{...answer,mediaKind:'áudio'}])).kind,'none');
});
