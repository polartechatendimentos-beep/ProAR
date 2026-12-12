import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleChatQueue} from '../lib/chatdesk-eligible-queue.ts';

const now=Date.parse('2026-12-12T10:30:00Z');
const actor={username:'ana',displayName:'Ana',role:'Técnico',sectors:['Técnico','Financeiro'],writeSectors:['Técnico'],canWrite:true,admin:false};
const chat=(phone,extra={})=>({companyId:'a',phone,name:'Cliente',sector:'Técnico',stage:'Novo contato',assignee:'',revision:1,botPaused:false,optOut:false,messages:[{id:phone,direction:'in',text:'Meu ar não gela',at:'2026-12-12T10:00:00Z'}],requests:[],updatedAt:'2026-12-12T10:00:00Z',...extra});
test('recommendations exclude blocked, assigned to others, read-only and foreign chats',()=>{
 const items=[chat('1'),chat('2',{companyId:'b'}),chat('3',{assignee:'outro'}),chat('4',{sector:'Financeiro'}),chat('5',{optOut:true}),chat('6',{stage:'Concluído'}),chat('7',{assignee:'ana'})];
 const snapshot=structuredClone(items);
 assert.deepEqual(eligibleChatQueue(items,actor,'a',now).map(x=>x.chat.phone),['7','1']);
 assert.deepEqual(eligibleChatQueue(items,actor,'a',now,'7').map(x=>x.chat.phone),['1']);
 assert.deepEqual(eligibleChatQueue(items,{...actor,canWrite:false},'a',now),[]);
 assert.deepEqual(items,snapshot);
});
test('technical urgency precedes ordinary waiting; answered messages are excluded',()=>{
 const normal=chat('1',{assignee:'ana'});
 const urgent=chat('2',{messages:[{id:'u',direction:'in',text:'Saiu fumaça',at:'2026-12-12T10:25:00Z'}]});
 const answered=chat('3',{messages:[...chat('3').messages,{id:'out',direction:'out',text:'Olá',at:'2026-12-12T10:05:00Z',actor:'ana',status:'accepted'}]});
 assert.deepEqual(eligibleChatQueue([normal,answered,urgent],actor,'a',now).map(x=>x.chat.phone),['2','1']);
});
