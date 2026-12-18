import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {applyCadenceCommand,parseCadenceCommand,validCadenceState,MAX_CADENCES,MAX_STEPS} from "../lib/chatdesk-prospect-cadence.ts";

const step={id:"00000000-0000-4000-8000-000000000002",channel:"whatsapp",delayDays:2,title:"Retorno de interesse",draft:"Somente rascunho"};
const initial={revision:0,id:"00000000-0000-4000-8000-000000000001",name:"Prospecção por setor",status:"revisao",steps:[step]};
const at="2026-12-14T00:00:00.000Z";

test("persists only the ordered planning fields and enforces tenant isolation",()=>{
 const state={companyId:"polar",revision:0,cadences:[]};
 const command=parseCadenceCommand(initial);
 const created=applyCadenceCommand(state,command,at);
 assert.equal(created.revision,1);
 assert.equal(created.cadences[0].updatedAt,at);
 assert.deepEqual(created.cadences[0].steps,[step]);
 assert.equal(validCadenceState(created,"polar"),true);
 assert.equal(validCadenceState(created,"outro"),false);
 assert.equal("send" in created.cadences[0],false);
 assert.equal(applyCadenceCommand(created,command,at),null);
 const paused=applyCadenceCommand(created,parseCadenceCommand({...initial,revision:1,status:"pausada"}),at);
 assert.equal(paused.cadences.length,1);
 assert.equal(paused.cadences[0].status,"pausada");
 const resumed=applyCadenceCommand(paused,parseCadenceCommand({...initial,revision:2}),at);
 assert.deepEqual(resumed.cadences[0].steps,[step]);
});

test("rejects duplicates, oversized drafts, send flags and invalid intervals",()=>{
 for(const input of [
  {...initial,send:true}, {...initial,status:"ativa"}, {...initial,steps:[]}, {...initial,steps:[step,step]},
  {...initial,steps:Array(MAX_STEPS+1).fill(step)}, {...initial,steps:[{...step,channel:"sms"}]},
  {...initial,steps:[{...step,delayDays:-1}]}, {...initial,steps:[{...step,delayDays:1.2}]},
  {...initial,steps:[{...step,delayDays:91}]}, {...initial,steps:[{...step,draft:"a".repeat(1501)}]},
  {...initial,steps:[{...step,recipient:"5517000000000"}]}
 ])assert.throws(()=>parseCadenceCommand(input));
 const existing=Array.from({length:MAX_CADENCES},(_,i)=>({...initial,id:"00000000-0000-4000-8001-"+String(i).padStart(12,"0"),updatedAt:at}));
 assert.throws(()=>applyCadenceCommand({companyId:"polar",revision:0,cadences:existing},parseCadenceCommand(initial),at),/Limite/);
});

test("route writes only the planning key with admin and optimistic auth scope",async()=>{
 const route=await readFile(new URL("../app/api/atendimento/prospeccao/cadencias/route.ts",import.meta.url),"utf8");
 assert.match(route,/chatdesk-prospect-cadences:/);
 assert.match(route,/!access\?\.actor\.admin/);
 assert.match(route,/read\(access\.companyId\)/);
 assert.match(route,/validCadenceState\(previous,companyId\)/);
 assert.match(route,/commitJsonState\(databaseFetch,db\.url,headers,id,previous,next\)/);
 assert.doesNotMatch(route,/sendMail|dispatchEvolution|createBroadcast|scheduleMessage|onConflict.*update/i);
 const panel=await readFile(new URL("../app/atendimento/ProspectCadences.tsx",import.meta.url),"utf8");
 assert.match(panel,/Aberturas[\s\S]*?Sem medição/);
 assert.match(panel,/Respostas[\s\S]*?Sem medição/);
 assert.match(panel,/não agenda, publica nem envia/);
});
