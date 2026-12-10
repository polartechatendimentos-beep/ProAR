import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {broadcastAudiencePreview,parseBroadcastSegment,broadcastDraftTemplates} from "../lib/chatdesk-broadcast-draft.ts";

const now=Date.parse("2026-12-01T12:00:00Z");
const companyId="tenant-fixture";
const allowed=(extra={})=>({channel:"whatsapp",purpose:"marketing",status:"granted",recordedAt:"2026-11-30T10:00:00Z",evidenceId:"fixture:example",...extra});
const row=(phone,extra={})=>({companyId,phone,optOut:false,marketingConsent:allowed(),...extra});
const count=(rows)=>broadcastAudiencePreview(companyId,rows,now,true);

test("only recorded, evidenced opt-in for WhatsApp marketing qualifies; consent is never inferred",()=>{
  assert.deepEqual(count([
    row("5511990000001"),
    row("5511990000002",{marketingConsent:undefined,lastMessage:"Oi"}),
    row("5511990000003",{marketingConsent:allowed({purpose:"service"})}),
    row("5511990000004",{marketingConsent:allowed({channel:"email"})}),
    row("5511990000005",{marketingConsent:allowed({evidenceId:""})}),
    row("5511990000006",{marketingConsent:allowed({recordedAt:"2026-12-05T12:00:00Z"})}),
    row("5511990000007",{optOut:undefined}),
    row("5511990000008",{marketingConsent:allowed({recordedAt:"não informado"})}),
    row("fake 5511990000009"),
    row("5511990000010",{marketingConsent:allowed({recordedAt:"2026-11-31T00:00:00Z"})}),
  ]),{eligible:1,complete:true});
});
test("normalizes repeated Brazilian numbers, opt-out or explicit marketing revocation wins",()=>{
  const repeated=[row("+55 (11) 99000-0000"),row("(11) 99000-0000")];
  assert.deepEqual(count(repeated),{eligible:1,complete:true});
  assert.equal(count([...repeated,row("5511990000000",{optOut:true,marketingConsent:undefined})]).eligible,0);
  assert.equal(count([row("5511990000000",{marketingConsent:allowed({status:"revoked",recordedAt:""})}),...repeated]).eligible,0);
});
test("both grants and opt-outs from a different tenant are ignored; no partial count",()=>{
  const rows=[row("5511990000001"),row("5511990000001",{companyId:"other",optOut:true}),row("5511990000002",{companyId:"other"})];
  assert.deepEqual(count(rows),{eligible:1,complete:true});
  assert.deepEqual(broadcastAudiencePreview(companyId,rows,now,false),{eligible:null,complete:false});
});
test("aggregate API has tenant admin guard and only an HTTP GET; UI does not submit the draft",()=>{
  const root=new URL("../",import.meta.url);
  const api=readFileSync(new URL("app/api/atendimento/transmissoes/route.ts",root),"utf8");
  const panel=readFileSync(new URL("app/atendimento/BroadcastDraftPanel.tsx",root),"utf8");
  assert.match(api,/!access\?\.actor\.admin/);
  const scanner=readFileSync(new URL("lib/chatdesk-campaign-audience.ts",root),"utf8");
  assert.match(scanner,/chatDb\(companyId\)/);
  assert.match(scanner,/row\.payload\?\.companyId!==companyId/);
  assert.match(api,/Cache-Control":"private, no-store/);
  assert.match(api,/reply\(await scanMarketingAudience\(access\.companyId,segment\)\)/);
  assert.match(scanner,/broadcastAudiencePreview\(companyId,audience/);
  assert.doesNotMatch(api,/function (POST|PUT|PATCH|DELETE)|dispatchEvolutionJob/);
  assert.doesNotMatch(panel,/localStorage|sessionStorage|method\s*:|JSON\.stringify/);
});

test("segmenta consentimentos sem permitir revogação fora do segmento",()=>{
 const a=row("5511990000001",{sector:"Comercial",stage:"Concluído"});
 const b=row("5511990000002",{sector:"PMOC",stage:"Em atendimento"});
 const duplicate=row("5511990000001",{sector:"Financeiro",stage:"Novo contato",marketingConsent:allowed({status:"revoked"})});
 const segment=parseBroadcastSegment("Comercial","Concluído");
 assert.equal(broadcastAudiencePreview(companyId,[a,b],now,true,segment).eligible,1);
 assert.equal(broadcastAudiencePreview(companyId,[a,b,duplicate],now,true,segment).eligible,0);
 assert.equal(broadcastAudiencePreview(companyId,[a,b],now,true,{sector:"PMOC"}).eligible,1);
 assert.equal(broadcastAudiencePreview(companyId,[a,b],now,true,{stage:"Novo contato"}).eligible,0);
 assert.deepEqual(broadcastAudiencePreview(companyId,[a],now,false,segment),{eligible:null,complete:false});
 assert.throws(()=>parseBroadcastSegment("Qualquer","Concluído"));
 assert.throws(()=>parseBroadcastSegment("Comercial","Inexistente"));
 assert.ok(broadcastDraftTemplates.every(t=>t.text.includes("PARAR")&&t.text.length<=1000));
});
