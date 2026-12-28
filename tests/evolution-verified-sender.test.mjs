import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {isPolartech,polartechWhatsAppNumbers} from "../lib/proar-whatsapp-purpose.ts";
import {resolveVerifiedSender,verifiedSenderSource} from "../lib/evolution-verified-sender.ts";

const company="tenant-test";
const general={channel:"2",instance:"instance-general",accountNumber:"551100000001"};
const commercial={channel:"principal",instance:"instance-commercial",accountNumber:"551100000002"};
const config=(origin)=>({instance:origin.instance,base:new URL("https://test.invalid/"),key:"fictitious"});
const accounts={principal:commercial,"2":general};
const lookup=async(id,channel)=>{assert.equal(id,company);return accounts[channel]?config(accounts[channel]):null;};
const verify=async(c,ch)=>accounts[ch]?.instance===c.instance?accounts[ch]:{channel:ch,instance:c.instance};

test("selects original additional connection instead of the default commercial account",async()=>{
 const result=await resolveVerifiedSender(company,general,lookup,verify);
 assert.equal(result.instance,general.instance);
 assert.equal((await resolveVerifiedSender(company,commercial,lookup,verify)).instance,commercial.instance);
});
test("never falls back when an account is not verified or is re-paired",async()=>{
 for(const origin of [{...general,accountNumber:undefined},{...general,channel:"4"},{...general,instance:"old"},{...general,accountNumber:"551100000003"}])
   assert.equal(await resolveVerifiedSender(company,origin,lookup,verify),null);
 assert.equal(await resolveVerifiedSender(company,general,lookup,async(c,ch)=>({channel:ch,instance:c.instance})),null);
});
test("refuses an account confirmed twice and isolates job keys by physical source",async()=>{
 assert.equal(await resolveVerifiedSender(company,general,lookup,async(c,ch)=>({...accounts[ch],accountNumber:general.accountNumber})),null);
 assert.notEqual(verifiedSenderSource("same-event",general),verifiedSenderSource("same-event",commercial));
 assert.throws(()=>verifiedSenderSource("event",{...general,accountNumber:undefined}));
});
async function jobHarness({changed=false,blocked=false,context=true,duplicate=false,uncertain=false}={}){
 const writes=[],sends=[];let resolves=0;
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/evolution-jobs.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const box={createHash,Date,JSON,encodeURIComponent,isPolartech,polartechWhatsAppNumbers,
  isWhatsAppContactBlocked:async()=>blocked,
  resolveTenantDb:async()=>({url:"https://db.invalid",key:"fake"}),tenantHeaders:()=>({}),
  evolutionConnection:async()=>({config:config(commercial)}),extraEvolutionConfig:(_,ch)=>ch==="2"?config(general):null,
  verifiedWhatsAppOrigin:verify,verifiedSenderSource,resolveVerifiedSender:async(...args)=>{resolves++;return changed&&resolves>1?null:resolveVerifiedSender(...args);},
  evolutionRequestWithConfig:async()=>({instance:{state:"open"}}),
  databaseFetch:async(url,opts)=>{writes.push(JSON.parse(opts.body));return {ok:true,json:async()=>duplicate?[]:[{}]};},
  sendEvolutionTextWithConfig:async(c,to,text)=>{sends.push({instance:c.instance,to,text});if(uncertain)throw Error("timeout");return {messageId:"simulated"};},
 };
 runInNewContext(source+"\nglobalThis.dispatch=dispatchVerifiedEvolutionJob;",box);
 const outcome=await box.dispatch(company,"test-event",general,"551100000009","Only synthetic",async()=>context);
 return {outcome,writes,sends,resolves};
}
test("verified dispatcher claims then rechecks the exact additional sender before simulated acceptance",async()=>{
 const r=await jobHarness();assert.equal(r.outcome.status,"accepted");assert.equal(r.resolves,2);assert.equal(r.sends.length,1);assert.equal(r.sends[0].instance,general.instance);assert.equal(r.writes[1].payload.status,"accepted");
});
test("no dispatch after account change, context loss, duplicate or opt-out",async()=>{
 for(const [options,status] of [[{changed:true},"blocked-context"],[{context:false},"blocked-context"],[{duplicate:true},"duplicate"],[{blocked:true},"blocked-optout"]]){
  const r=await jobHarness(options);assert.equal(r.outcome.status,status);assert.equal(r.sends.length,0);
 }
});
test("uncertain provider result is recorded without blind resend",async()=>{
 const r=await jobHarness({uncertain:true});assert.equal(r.outcome.status,"unknown");assert.equal(r.sends.length,1);assert.equal(r.writes[1].payload.status,"unknown");
});
