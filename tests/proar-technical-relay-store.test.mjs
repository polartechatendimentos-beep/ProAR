import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash,createHmac} from "node:crypto";
import {technicalHandoffTargets} from "../lib/proar-technical-recipients.ts";
import {planTechnicalRelay} from "../lib/proar-technical-relay.ts";
const companyId="SIM",phone="5517999990010",account="551721222806",staffA="5517999990011",staffB="5517999990012",origin={channel:"2",instance:"fixture",accountNumber:account},at="2026-12-26T20:00:00Z",botId="local:event",now=Date.parse(at),secret="synthetic-only-secret";
const settings={companyId,botEnabled:true,profile:{technicalHandoffAlerts:true,technicalRecipients:[{name:"A1",phone:staffA},{name:"B2",phone:staffB}]}};
const chat={companyId,phone,channelId:"2",sector:"Técnico",stage:"Em atendimento",assignee:"",botPaused:true,assistantHandoffAt:at,optOut:false,messages:[{id:"event",direction:"in",origin,text:"Dados fictícios",at},{id:botId,direction:"out",origin,actor:"local-assistant",assistantDisposition:"handoff",text:"Vou encaminhar",at}]};
test("stable case reference isolates original account, tenant and exact handoff without carrying customer content",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/proar-technical-relay-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const {prepareRelayRecord,validateRelayRecord,relayRecordId}=runInNewContext(source+"\n({prepareRelayRecord,validateRelayRecord,relayRecordId})",{createHash,createHmac,technicalHandoffTargets,Date});
 const row=prepareRelayRecord(settings,chat,botId,origin,secret,now);
 assert.match(row.reference,/^[A-F0-9]{12}$/);assert.deepEqual(JSON.parse(JSON.stringify(row.state.connection)),origin);assert.deepEqual(JSON.parse(JSON.stringify(row.state.recipientPhones)),[staffA,staffB]);
 assert.equal(prepareRelayRecord(settings,chat,botId,origin,secret,now+1).reference,row.reference);
 const otherOrigin={...origin,instance:"different"},other={...chat,messages:chat.messages.map(m=>({...m,origin:otherOrigin}))};
 assert.notEqual(prepareRelayRecord(settings,other,botId,otherOrigin,secret,now).reference,row.reference);
 assert.notEqual(relayRecordId(companyId,row.reference),relayRecordId("OTHER",row.reference));
 assert.throws(()=>validateRelayRecord(row,"OTHER",row.reference),/inconsistente/);
 assert.throws(()=>validateRelayRecord({...row,state:{...row.state,recipientPhones:[phone]}},companyId,row.reference),/inconsistente/);
 assert.equal(prepareRelayRecord(settings,{...chat,assignee:"staff"},botId,origin,secret,now),null);
 assert.doesNotMatch(JSON.stringify(row),/Dados fictícios|synthetic-only-secret/);
});
test("persistent creation is idempotent and CAS only admits the first responsible, even if JSONB reorders keys",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../lib/proar-technical-relay-store.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let stored=null,writes=0;
 const functions=runInNewContext(source+"\n({ensureTechnicalRelay,commitTechnicalRelay,readTechnicalRelay})",{
  createHash,createHmac,Date,technicalHandoffTargets,requiredSecret:()=>secret,chatDb:async()=>({url:"https://fake.invalid",key:"test"}),
  tenantHeaders:()=>({}),databaseFetch:async()=>({ok:true,json:async()=>stored?[{payload:stored}]:[]}),
  commitJsonState:async(_fetch,_url,_headers,_id,previous,payload)=>{
   if((previous&&previous.revision!==stored?.revision)||(!previous&&stored))return {ok:false,conflict:true};
   writes++;stored=structuredClone(payload);
   const reorder=value=>Array.isArray(value)?value.map(reorder):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).reverse().map(([k,v])=>[k,reorder(v)])):value;
   return {ok:true,payload:reorder(stored)};
  }
 });
 const first=await functions.ensureTechnicalRelay(settings,chat,botId,origin),again=await functions.ensureTechnicalRelay(settings,chat,botId,origin);
 assert.equal(first.reference,again.reference);assert.equal(first.state.expiresAt,again.state.expiresAt);assert.equal(writes,1);
 const live={companyId,customerPhone:phone,connection:origin,handoffPending:true,optOut:false,assignedInCentral:false};
 const e=(id,p)=>({companyId,phone:p,origin,id,text:"ASSUMIR "+first.reference,at:first.createdAt});
 const a=planTechnicalRelay(first.state,e("A",staffA),live,first.createdAt),b=planTechnicalRelay(first.state,e("B",staffB),live,first.createdAt);
 const won=await functions.commitTechnicalRelay(first,a.state);
 assert.equal(won.state.ownerPhone,staffA);assert.equal(won.revision,2);
 await assert.rejects(()=>functions.commitTechnicalRelay(first,b.state),/Outro responsável/);
 assert.equal(writes,2);assert.equal((await functions.readTechnicalRelay(companyId,first.reference)).state.ownerPhone,staffA);
 await assert.rejects(()=>functions.commitTechnicalRelay(won,{...won.state,ownerPhone:staffB,processed:[...won.state.processed,"x"]}),/não autorizada/);
});
