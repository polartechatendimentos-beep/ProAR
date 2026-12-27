import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {validateTechnicalRecipients,isTechnicalRecipient,technicalHandoffTargets,technicalAlertDraft} from "../lib/proar-technical-recipients.ts";
import {defaultChatCompanyProfile,validateChatCompanyProfile} from "../lib/chatdesk-company-profile.ts";
const companyId="SIM",phone="5517999990010",account="551721222800",origin={channel:"principal",instance:"fixture",accountNumber:account},at="2026-12-26T20:00:00Z",botId="local:event";
const recipients=validateTechnicalRecipients([{name:"Responsável A",phone:"(17) 99999-0011"},{name:"Responsável B",phone:"5517999990012"}]);
const settings={companyId,revision:1,botEnabled:true,profile:{...defaultChatCompanyProfile(),technicalRecipients:recipients,technicalHandoffAlerts:true}};
const conversation={companyId,phone,name:"CLIENTE PRIVADO",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:true,assistantHandoffAt:at,optOut:false,messages:[{id:"event",direction:"in",origin,text:"CONTEÚDO PRIVADO",at},{id:botId,direction:"out",origin,actor:"local-assistant",assistantDisposition:"handoff",text:"Vou encaminhar.",at,status:"accepted"}]};
test("tenant staff configuration is normalized, optional, validated and disabled by default",()=>{
 assert.equal(recipients[0].phone,"5517999990011");
 assert.equal(defaultChatCompanyProfile().technicalHandoffAlerts,undefined);
 assert.equal(validateChatCompanyProfile(settings.profile).technicalHandoffAlerts,true);
 assert.equal(isTechnicalRecipient(settings.profile,recipients[0].phone),true);
 assert.equal(isTechnicalRecipient({...settings.profile,technicalHandoffAlerts:false},recipients[0].phone),false);
 assert.throws(()=>validateTechnicalRecipients([recipients[0],{name:"Outro",phone:recipients[0].phone}]),/duplicados/);
 assert.throws(()=>validateChatCompanyProfile({...settings.profile,technicalRecipients:[]}),/responsáveis/);
 assert.equal(technicalAlertDraft(settings,"OTHER",recipients[0].phone,account,phone),null);
 const draft=technicalAlertDraft(settings,companyId,recipients[0].phone,account,phone);
 assert.match(draft.url,/wa.me\/5517999990011/);assert.doesNotMatch(draft.message,/CONTEÚDO PRIVADO|5517999990010/);
});
test("alerts only for exact pending handoff, excluding customer, sender, conflicting account and stale assignment",()=>{
 assert.deepEqual(technicalHandoffTargets(settings,conversation,botId,origin),recipients);
 for(const c of [{...conversation,assignee:"human"},{...conversation,botPaused:false},{...conversation,stage:"Concluído"},{...conversation,optOut:true},{...conversation,assistantHandoffAt:"different"},{...conversation,companyId:"OTHER"},{...conversation,messages:[conversation.messages[0],{...conversation.messages[1],assistantDisposition:"continue"}]}])assert.deepEqual(technicalHandoffTargets(settings,c,botId,origin),[]);
 assert.deepEqual(technicalHandoffTargets(settings,conversation,botId,{...origin,accountNumber:"5517999999999"}),[]);
 assert.deepEqual(technicalHandoffTargets({...settings,botTestPhone:"5517999990000"},conversation,botId,origin),[]);
 assert.deepEqual(technicalHandoffTargets({...settings,profile:{...settings.profile,technicalRecipients:[{name:"Self",phone},{name:"Sender",phone:account}]}},conversation,botId,origin),[]);
});
test("store dispatches exactly the designated internal contacts, records outcomes and rechecks assignment and account",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/proar-technical-transfer-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let current=structuredClone(conversation),nowSettings=structuredClone(settings),active=origin,dispatches=[],claimed=new Set();
 const notify=runInNewContext(source+"\nnotifyTechnicalHandoff",{
  createHash,URL,URLSearchParams,Date,technicalHandoffTargets,process:{env:{}},
  supabaseRest:async()=>({ok:true,json:async()=>[{id:companyId,status:"active",slug:"fixture"}]}),
  companyUrl:slug=>"https://"+slug+".proar.online",isReservedSlug:()=>false,tenantSlugFromHost:host=>host.split(".")[0],
  chatSettings:async()=>nowSettings,readChat:async()=>current,evolutionConnection:async()=>({config:{}}),verifiedWhatsAppOrigin:async()=>active,originMatchesChat:()=>true,
  dispatchVerifiedEvolutionJob:async(id,key,sender,to,text,guard)=>{assert.equal(id,companyId);assert.equal(sender.accountNumber,account);if(!await guard())return {status:"blocked-context"};if(claimed.has(key))return {status:"duplicate"};claimed.add(key);dispatches.push({to,text});return {status:"accepted"};},
  changeChat:async(id,p,fn)=>{assert.equal(id,companyId);assert.equal(p,phone);current=fn(current)||current;}
 });
 await notify(companyId,phone,botId,origin);
 assert.deepEqual(dispatches.map(d=>d.to).sort(),recipients.map(r=>r.phone).sort());
 for(const d of dispatches){assert.match(d.text,/https:\/\/fixture.proar.online\/atendimento\?canal=whatsapp#contato=5517999990010/);assert.doesNotMatch(d.text,/CONTEÚDO PRIVADO|CLIENTE PRIVADO/);}
 assert.equal(current.technicalTransferAlerts.results.length,2);assert.ok(current.technicalTransferAlerts.results.every(r=>r.status==="accepted"));
 await notify(companyId,phone,botId,origin);assert.equal(dispatches.length,2);
 active={...origin,accountNumber:"5517999998888"};claimed.clear();await notify(companyId,phone,botId,origin);assert.equal(dispatches.length,2);
 current={...current,assignee:"staff"};active=origin;await notify(companyId,phone,botId,origin);assert.equal(dispatches.length,2);
});
