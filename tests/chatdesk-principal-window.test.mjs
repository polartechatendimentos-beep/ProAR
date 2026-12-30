import test from "node:test";
import assert from "node:assert/strict";
import {readPrincipalWindow,principalQueueScope,PrincipalQueueScopeChanged,PrincipalQueueAccessError} from "../lib/chatdesk-principal-window.ts";
const actor={username:"fixture",displayName:"Operador fictício",role:"Atendente",admin:false,canWrite:true,sectors:["Geral","Técnico"],writeSectors:["Geral"]};
const row=(phone,revision=1,more={})=>({companyId:"fixture",phone,revision,sector:"Geral",...more});
const page=(items=[],hasMore=false,nextOffset=0,user=actor)=>({companyId:"fixture",actor:user,settings:{companyId:"fixture"},history:[],items,hasMore,nextOffset});
const a="5511999990001",b="5511999990002",c="5511999990003";
test("refresh keeps all opened authorized pages, deduplicates by newest revision and rejects other channels",async()=>{
 const calls=[];
 const result=await readPrincipalWindow(async offset=>{calls.push(offset);return offset===0?page([row(a,3),row(b,2),row(c,1,{companyId:"other"})],true,100):page([row(a,1),row(c,2),row("5511999990004",1,{channelId:"2"}),row("5511999990005",1,{sector:"Financeiro"})],false,103)},100,principalQueueScope(page()));
 assert.deepEqual(calls,[0,100]);assert.deepEqual(result.data.items.map(x=>[x.phone,x.revision]),[[a,3],[b,2],[c,2]]);
 assert.equal(result.throughOffset,100);assert.equal(result.data.hasMore,false);
});
test("identity or permissions changing before the first page resets previous depth",async()=>{
 const restricted={...actor,sectors:["Geral"],writeSectors:[]};
 const result=await readPrincipalWindow(async offset=>{assert.equal(offset,0);return page([row(a)],true,100,restricted)},400,principalQueueScope(page()));
 assert.equal(result.throughOffset,0);assert.equal(result.data.hasMore,true);
 assert.notEqual(result.scope,principalQueueScope(page()));
});
test("reject mid-window scope change, unauthenticated second page and non-advancing cursor",async()=>{
 await assert.rejects(readPrincipalWindow(async offset=>offset===0?page([],true,100):page([],false,100,{...actor,username:"different"}),100,""),PrincipalQueueScopeChanged);
 await assert.rejects(readPrincipalWindow(async offset=>{if(offset)throw new PrincipalQueueAccessError(401,"Sessão encerrada");return page([],true,100)},100,""),PrincipalQueueAccessError);
 await assert.rejects(readPrincipalWindow(async()=>page([],true,0),100,""),/página inválida/);
});
test("scope does not depend on sector ordering but detects write privilege changes",()=>{
 assert.equal(principalQueueScope(page()),principalQueueScope(page([],false,0,{...actor,sectors:[...actor.sectors].reverse()})));
 assert.notEqual(principalQueueScope(page()),principalQueueScope(page([],false,0,{...actor,canWrite:false})));
});
