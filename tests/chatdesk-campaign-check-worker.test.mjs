import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {processDueCampaignChecks} from "../lib/chatdesk-campaign-check-worker.ts";
const now=Date.parse("2026-12-10T12:00:00Z");
const campaign=(id,patch={})=>({id,name:"Campanha "+id,message:"Responda PARAR",segment:{},plannedDate:"",status:"approved",history:[],updatedAt:new Date(now).toISOString(),check:{status:"scheduled",scheduledAt:"2026-12-10T11:00:00.000Z"},...patch});
const state=(campaigns)=>({companyId:"polartech-test",revision:1,campaigns});
function fixture(initial,scan=async()=>({complete:true,eligible:2})){
 let value=structuredClone(initial),writes=0,scans=0;
 const deps={now:()=>now,read:async()=>structuredClone(value),scan:async(segment)=>{scans++;return scan(segment);},commit:async(prev,next)=>{if(value.revision!==prev.revision)return "conflict";value=structuredClone(next);writes++;return "saved";}};
 return {deps,value:()=>value,writes:()=>writes,scans:()=>scans};
}
test("processa apenas conferências vencidas e aprovadas, limita lote e evita repetição",async()=>{
 const f=fixture(state([campaign("a"),campaign("b"),campaign("c"),campaign("d"),campaign("future",{check:{status:"scheduled",scheduledAt:"2026-12-11T12:00:00Z"}}),campaign("draft",{status:"draft"})]));
 const first=await processDueCampaignChecks("polartech-test",f.deps);
 assert.equal(first.checked,3);assert.equal(first.deferred,true);assert.equal(f.writes(),3);
 const second=await processDueCampaignChecks("polartech-test",f.deps);
 assert.equal(second.checked,1);assert.equal(f.writes(),4);
 assert.equal((await processDueCampaignChecks("polartech-test",f.deps)).checked,0);
 assert.equal(f.value().campaigns[0].history[0].actor,"system-campaign-check");
});
test("falha da consulta bloqueia resultado e conflitos não sobrescrevem cancelamentos",async()=>{
 const f=fixture(state([campaign("a")]),async()=>{throw Error("offline");});
 assert.equal((await processDueCampaignChecks("polartech-test",f.deps)).blocked,1);
 assert.equal(f.value().campaigns[0].check.eligible,undefined);
 const c=fixture(state([campaign("a")]));
 c.deps.commit=async()=>"conflict";
 assert.equal((await processDueCampaignChecks("polartech-test",c.deps)).conflicts,1);
 assert.equal(c.value().campaigns[0].check.status,"scheduled");
 await assert.rejects(processDueCampaignChecks("outra-empresa",c.deps));
});
test("cron é autenticado, restrito ao piloto e sem capacidade de disparo",()=>{
 const code=readFileSync(new URL("../app/api/cron/campaign-checks/route.ts",import.meta.url),"utf8");
 assert.match(code,/timingSafeEqual/);assert.match(code,/PROAR_CAMPAIGN_CHECK_AUTOMATION_ENABLED/);assert.match(code,/primaryAutomationCompany/);assert.match(code,/commitJsonState/);
 assert.doesNotMatch(code,/dispatchEvolutionJob|sendMessage/);
 const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 assert.equal(config.crons.filter(c=>c.path==="/api/cron/campaign-checks").length,1);
});
