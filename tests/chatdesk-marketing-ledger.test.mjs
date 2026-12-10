import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {normalizeWhatsAppPhone} from "../lib/chatdesk-phone.ts";
import {commitJsonState} from "../lib/state-commit.ts";
import {initializeMarketingLedger,reserveMarketingAttempt,transitionMarketingAttempt,ledgerContactDecision,validateMarketingLedger} from "../lib/chatdesk-marketing-ledger.ts";
const at="2026-12-10T12:00:00Z",now=Date.parse(at),candidate={companyId:"a",contactKey:"c",consent:true,optOut:false};
const campaign={id:"campaign-a",status:"approved",check:{status:"checked",eligible:2,checkedAt:at}};
const ledger=()=>initializeMarketingLedger("a","c",{verifiedAt:at,reference:"audit:fixture",actor:"test"});
test("requires verified history, consent and fresh campaign; claims never repeat",()=>{
 assert.equal(ledgerContactDecision(null,campaign,candidate,now),"history_unavailable");
 const s=ledger(),r=reserveMarketingAttempt(s,campaign,candidate,"attempt-a",at);
 assert.equal(r.revision,2);assert.equal(s.attempts.length,0);
 assert.throws(()=>reserveMarketingAttempt(r,campaign,candidate,"another",at),/duplicate/);
 assert.throws(()=>reserveMarketingAttempt(r,{...campaign,id:"b"},candidate,"another",at),/frequency/);
 assert.throws(()=>reserveMarketingAttempt(s,campaign,{...candidate,optOut:true},"a",at),/consent/);
 assert.throws(()=>reserveMarketingAttempt(s,{...campaign,status:"draft"},candidate,"a",at),/campaign_not_ready/);
 assert.throws(()=>validateMarketingLedger(s,"other","c"));
});
test("only unsent reservations can cancel; uncertainty is not a retry opportunity",()=>{
 const r=reserveMarketingAttempt(ledger(),campaign,candidate,"a",at);
 const canceled=transitionMarketingAttempt(r,"a",{status:"cancelled"},at);
 assert.equal(reserveMarketingAttempt(canceled,campaign,candidate,"b",at).attempts.length,2);
 assert.throws(()=>transitionMarketingAttempt(r,"a",{status:"accepted",providerMessageId:"p"},at));
 const started=transitionMarketingAttempt(r,"a",{status:"started"},at);
 assert.throws(()=>transitionMarketingAttempt(started,"a",{status:"started"},at));
 assert.throws(()=>transitionMarketingAttempt(started,"a",{status:"cancelled"},at));
 const uncertain=transitionMarketingAttempt(started,"a",{status:"unknown"},at);
 assert.throws(()=>reserveMarketingAttempt(uncertain,campaign,candidate,"b",at),/duplicate/);
 const accepted=transitionMarketingAttempt(uncertain,"a",{status:"accepted",providerMessageId:"provider-a"},at);
 assert.throws(()=>transitionMarketingAttempt(accepted,"a",{status:"read",providerMessageId:"other"},at));
 const delivered=transitionMarketingAttempt(accepted,"a",{status:"delivered",providerMessageId:"provider-a"},at);
 const read=transitionMarketingAttempt(delivered,"a",{status:"read",providerMessageId:"provider-a"},at);
 assert.equal(read.attempts[0].status,"read");assert.equal(read.attempts[0].events.length,6);
 assert.throws(()=>transitionMarketingAttempt(read,"a",{status:"failed"},at));
});
test("ledger persistence uses optimistic version and the public endpoint is read only",()=>{
 const store=readFileSync(new URL("../lib/chatdesk-marketing-ledger-store.ts",import.meta.url),"utf8");
 assert.match(store,/commitJsonState/);assert.match(store,/expectedRevision/);assert.match(store,/row\.previous\?\.revision/);assert.match(store,/readChat\(companyId,number\)/);
 const api=readFileSync(new URL("../app/api/atendimento/campanhas/historico/route.ts",import.meta.url),"utf8");
 assert.match(api,/!access\?\.actor\.admin/);assert.match(api,/sendEnabled:false/);assert.doesNotMatch(api,/function POST|dispatchEvolutionJob|commitMarketingLedger/);
});

test("unresolved old reservation blocks a second campaign and concurrent revisions never overwrite",async()=>{
 const r=reserveMarketingAttempt(ledger(),campaign,candidate,"old",at);
 const later=now+8*86400000;
 assert.equal(ledgerContactDecision(r,{...campaign,id:"next"},candidate,later),"frequency");
 const code=stripTypeScriptTypes(readFileSync(new URL("../lib/chatdesk-marketing-ledger-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const company="fixture",phone="5517999990000",key=createHash("sha256").update(JSON.stringify([company,phone])).digest("hex");
 const initial=initializeMarketingLedger(company,key,{verifiedAt:at,reference:"fixture:audit",actor:"test"});
 let saved=null;
 const fake=async(url,options={})=>{
  if(options.method==="POST"){if(saved)return Response.json([]);saved=JSON.parse(options.body).payload;return Response.json([{payload:saved}]);}
  if(options.method==="PATCH"){const revision=new URL(url).searchParams.get("payload->>revision");if(revision!=="eq."+saved?.revision)return Response.json([]);saved=JSON.parse(options.body).payload;return Response.json([{payload:saved}]);}
  return Response.json(saved?[{payload:saved}]:[]);
 };
 const store=runInNewContext(code+"\n({readMarketingLedger,commitMarketingLedger})",{createHash,normalizeWhatsAppPhone,encodeURIComponent,assertActiveWhatsAppCompany:async()=>{},chatDb:async()=>({url:"https://fixture.invalid",key:"fixture"}),tenantHeaders:()=>({}),databaseFetch:fake,validateMarketingLedger,commitJsonState});
 assert.equal((await store.readMarketingLedger(company,phone)).previous,null);
 assert.equal(await store.commitMarketingLedger(company,phone,0,initial),"saved");
 const next=reserveMarketingAttempt(initial,campaign,{companyId:company,contactKey:key,consent:true,optOut:false},"first",at);
 const alternate=reserveMarketingAttempt(initial,{...campaign,id:"other"},{companyId:company,contactKey:key,consent:true,optOut:false},"second",at);
 const results=await Promise.all([store.commitMarketingLedger(company,phone,1,next),store.commitMarketingLedger(company,phone,1,alternate)]);
 assert.equal(results.filter(x=>x==="saved").length,1);assert.equal(results.filter(x=>x==="conflict").length,1);
 assert.equal(saved.attempts.length,1);assert.equal(saved.revision,2);
});
