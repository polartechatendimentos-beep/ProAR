import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {crmItemsForChat,prepareCrmContactSource,prepareCrmAction,confirmedCrmAction,canWriteCrmChat,parseCrmAction,CrmError} from "../lib/chatdesk-crm.ts";
import {crmConversationOrigin,quoteOriginMatches} from "../lib/proar-crm-evidence.ts";
import {isChatAttended} from "../lib/chatdesk-next-action.ts";
import {canReadChat} from "../lib/chatdesk-local.ts";
import {additionalCrmReview} from "../lib/chatdesk-crm-channel-review.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {stateSaveOutcome} from "../lib/state-save-confirmation.ts";
const companyId="fixture-company",phone="5517999991234",now=new Date("2027-01-01T04:00:00Z"),origin={channel:"2",instance:"fixture-2",accountNumber:"551721222806"};
const actor={username:"qa",admin:false,canWrite:true,sectors:["Comercial"],writeSectors:["Comercial"]};
const chat={companyId,channelId:"2",phone,name:"Cliente",sector:"Comercial",stage:"Novo contato",assignee:"",requests:[],messages:[{id:"shared-id",direction:"in",text:"Orçamento para instalar um ar",at:now.toISOString(),origin}],revision:2,botPaused:true,optOut:false,updatedAt:now.toISOString()};
const principal={...chat,channelId:undefined,messages:[{...chat.messages[0],origin:{channel:"principal",instance:"fixture-1",accountNumber:"5517996736274"}}]};
const customer={id:"CLI-1",name:"CLIENTE CADASTRADO",status:"Ativo",phone:"(17) 99999-1234"};
const base=()=>({customers:[customer],serviceOrders:[],moduleRecords:{},_revision:3,_companyId:companyId});
const caps={draft:true,convert:true,source:false};
const action=(state,c=chat)=>({action:"draft",phone,key:crmItemsForChat(state,c,caps,now)[0].key});
const draft=(state=base(),c=chat)=>prepareCrmAction(state,c,action(state,c),now);
test("physical account contributes to keys and budget IDs, existing principal IDs stay stable",()=>{
 const first=draft(),p=draft(base(),principal);
 assert.notEqual(first.budgetId,p.budgetId);
 assert.notEqual(first.next.moduleRecords.Orçamentos[0].crmContactKey,p.next.moduleRecords.Orçamentos[0].crmContactKey);
 assert.equal(first.next.moduleRecords.Orçamentos[0].value,undefined);
 assert.equal(first.next.moduleRecords.Orçamentos[0].crmOriginAccount,origin.accountNumber);
 assert.equal(prepareCrmAction(first.next,chat,action(first.next),now).replay,true);
 assert.throws(()=>prepareCrmAction(first.next,principal,action(first.next,principal),now),/outro número/);
 assert.throws(()=>prepareCrmAction(p.next,chat,action(p.next,chat),now),/outro número/);
 assert.throws(()=>prepareCrmAction(base(),chat,{action:"draft",phone},now),/oportunidade exata/);
});
test("legacy additional quote never reused unless number provenance matches",()=>{
 const old=draft(base(),principal).next.moduleRecords.Orçamentos[0];
 const exact={...old,crmOriginChannel:"2",crmOriginAccount:origin.accountNumber,crmOriginInstance:origin.instance};
 const state={...base(),moduleRecords:{"Orçamentos":[exact]}};
 assert.equal(crmItemsForChat(state,chat,caps,now)[0].budgetId,exact.id);
 assert.equal(prepareCrmAction(state,chat,{action:"draft",phone,key:exact.crmLeadKey},now).replay,true);
 const foreign={...exact,crmOriginAccount:"5517999990000"};
 assert.equal(crmItemsForChat({...base(),moduleRecords:{"Orçamentos":[foreign]}},chat,caps,now)[0].budgetId,undefined);
});
test("read-only or unauthorized projections never expose action keys; attended or opt-out blocks new draft",()=>{
 const ready=additionalCrmReview(base(),[chat],companyId,actor,origin,now,caps).items[0];
 assert.equal(ready.canDraft,true);assert.equal(ready.chatRevision,2);
 assert.equal(additionalCrmReview(base(),[{...chat,assignee:"other"}],companyId,actor,origin,now,caps).items[0].actionKey,undefined);
 assert.equal(additionalCrmReview(base(),[chat],companyId,actor,origin,now).items[0].actionKey,undefined);
 for(const blocked of [{...chat,optOut:true},{...chat,stage:"Concluído"}]){
  assert.equal(crmItemsForChat(base(),blocked,caps,now)[0].canDraft,false);
  assert.throws(()=>draft(base(),blocked),/interrupção|Reabra/);
 }
});
test("additional endpoint refuses stale revisions, wrong number, duplicate account, and forbidden roles; confirmed draft and OS have no side effects",async()=>{
 const src=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/numero/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let state=base(),current=chat,duplicate=false,role="Atendente",allowed=true,writes=0,readScopes=[];
 const route=runInNewContext(src+"\n({POST})",{NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},CrmError,parseCrmAction,prepareCrmContactSource,prepareCrmAction,confirmedCrmAction,canReadChat,canWriteCrmChat,crmConversationOrigin,stateSaveOutcome,chatAccess:()=>({companyId,actor,session:{role,companySlug:"fixture"}}),hasPermission:()=>allowed,assertActiveWhatsAppCompany:async()=>{},additionalChannel:v=>v,additionalWhatsAppChannels:["2","3","4"],evolutionConnection:async()=>({config:{instance:"fixture-1"}}),extraEvolutionConfig:(_c,ch)=>({instance:"fixture-"+ch}),verifiedWhatsAppOrigin:async(_cfg,ch)=>ch==="2"?origin:ch==="principal"&&duplicate?{...origin,channel:ch}:null,readChat:async(c,p,ch)=>{readScopes.push([c,p,ch]);return current;},getState:async()=>Response.json({state,canonicalCompanyId:companyId}),putState:async req=>{writes++;const body=await req.json();if(body._baseRevision!==state._revision)return Response.json({conflict:true},{status:409});state={...prepareOperationalState(state,body,{username:"qa",can:()=>true},new Date().toISOString()),_revision:state._revision+1};return Response.json({saved:true,state});}});
 const url="https://fixture.test/api/atendimento/crm/numero";
 const request=(body,org="https://fixture.test")=>({headers:new Headers({"X-Proar-Company-ID":companyId,"sec-fetch-site":"same-origin",origin:org}),nextUrl:new URL(url),url,text:async()=>JSON.stringify(body)});
 const payload={...action(state),channel:"2",account:origin.accountNumber,chatRevision:chat.revision,stateRevision:state._revision};
 assert.equal((await route.POST(request({...payload,channel:"principal"}))).status,400);
 assert.equal((await route.POST(request({...payload,account:"5517999990000"}))).status,409);
 duplicate=true;assert.equal((await route.POST(request(payload))).status,409);duplicate=false;
 current={...chat,revision:3};assert.equal((await route.POST(request(payload))).status,409);current=chat;
 assert.equal((await route.POST(request({...payload,stateRevision:1}))).status,409);
 allowed=false;assert.equal((await route.POST(request(payload))).status,403);allowed=true;
 assert.equal(writes,0);
 const first=await route.POST(request(payload));assert.equal(first.status,200);const result=await first.json();assert.equal(result.scope.channel,"2");assert.equal(state.moduleRecords.Orçamentos.length,1);assert.equal(writes,1);
 assert.equal((await (await route.POST(request(payload))).json()).replay,true);assert.equal(writes,1);
 const q=state.moduleRecords.Orçamentos[0];state={...state,_revision:state._revision+1,moduleRecords:{...state.moduleRecords,"Orçamentos":[{...q,status:"Aprovado",endDate:"2099-12-31",value:150,purchaseItems:[{id:"SRV-1",description:"Instalação",kind:"Serviço",quantity:1}]}]}};
 const conversion={...payload,action:"convert",budgetId:q.id,stateRevision:state._revision,key:q.crmLeadKey};
 role="Técnico";assert.equal((await route.POST(request(conversion))).status,403);role="Atendente";
 const converted=await route.POST(request(conversion));assert.equal(converted.status,200);const saved=await converted.json();assert.equal(state.serviceOrders.length,1);assert.equal(state.serviceOrders[0].id,saved.orderId);assert.equal(state.serviceOrders[0].date,"");assert.equal(state.serviceOrders[0].time,"");assert.equal(state.serviceOrders[0].tech,"");assert.equal(state.serviceOrders[0].whatsappUpdatesEnabled,false);assert.equal(writes,2);assert.ok(readScopes.every(([c,p,ch])=>c===companyId&&p===phone&&ch==="2"));
});

test("conversation shortcut reviews exact principal or additional contact, creates one unpriced draft only after confirmation",async()=>{
 const src=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/numero/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 for(const selected of [principal,chat]){
  let state=base(),current=selected,writes=0,allowed=true,duplicate=false;
  const physical=selected.messages[0].origin,channel=physical.channel;
  const route=runInNewContext(src+"\n({GET,POST})",{NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},CrmError,parseCrmAction,prepareCrmAction,confirmedCrmAction,canReadChat,canWriteCrmChat,crmConversationOrigin,crmItemsForChat,quoteOriginMatches,isChatAttended,stateSaveOutcome,chatAccess:()=>({companyId,actor,session:{role:"Atendente",companySlug:"fixture"}}),hasPermission:()=>allowed,assertActiveWhatsAppCompany:async()=>{},additionalChannel:v=>v,additionalWhatsAppChannels:["2","3","4"],evolutionConnection:async()=>({config:{instance:"fixture-1"}}),extraEvolutionConfig:(_c,ch)=>({instance:ch}),verifiedWhatsAppOrigin:async(_cfg,ch)=>ch===channel?physical:ch==="3"&&duplicate?{...physical,channel:ch}:null,readChat:async(c,p,ch)=>{assert.equal(c,companyId);assert.equal(ch,channel==="principal"?undefined:channel);return current;},getState:async()=>Response.json({state,canonicalCompanyId:companyId}),putState:async req=>{writes++;const body=await req.json();state={...prepareOperationalState(state,body,{username:"qa",can:()=>true},new Date().toISOString()),_revision:state._revision+1};return Response.json({saved:true,state});}});
  const url="https://fixture.test/api/atendimento/crm/numero",headers=new Headers({"X-Proar-Company-ID":companyId,"sec-fetch-site":"same-origin",origin:"https://fixture.test"});
  const get=(account=physical.accountNumber,p=phone)=>route.GET({headers,nextUrl:new URL(url+"?"+new URLSearchParams({channel,account,phone:p}))});
  const post=body=>route.POST({headers,nextUrl:new URL(url),url,text:async()=>JSON.stringify(body)});
  assert.equal((await get("5517999990000")).status,409);
  assert.equal((await get(physical.accountNumber,"5517999990000")).status,403);
  duplicate=true;assert.equal((await get()).status,409);duplicate=false;
  allowed=false;assert.equal((await get()).status,403);allowed=true;
  const response=await get();assert.equal(response.status,200);const review=await response.json();
  assert.equal(review.phone,phone);assert.equal(review.scope.channel,channel);assert.equal(review.items[0].canDraft,true);assert.equal(writes,0);
  const payload={action:"draft",mode:"conversation",channel,account:physical.accountNumber,phone,key:review.items[0].key,chatRevision:review.chatRevision,stateRevision:review.stateRevision};
  current={...selected,revision:3};assert.equal((await post(payload)).status,409);current=selected;
  const original=state;state={...state,customers:[{...customer,whatsappOptOut:true}]};assert.equal((await (await get()).json()).items[0].canDraft,false);assert.equal((await post(payload)).status,409);state=original;assert.equal(writes,0);
  const saved=await post(payload);assert.equal(saved.status,200);const result=await saved.json();assert.equal(result.phone,phone);assert.equal(result.scope.channel,channel);assert.equal(writes,1);
  assert.equal(state.moduleRecords.Orçamentos[0].value,undefined);assert.equal(state.moduleRecords.Orçamentos[0].crmOriginAccount,physical.accountNumber);assert.deepEqual(state.serviceOrders,[]);
  assert.equal((await (await post(payload)).json()).replay,true);assert.equal(writes,1);
  const existing=await (await get()).json();assert.equal(existing.items[0].budgetId,result.budgetId);assert.equal(existing.items.some(i=>i.canDraft),false);
 }
});

test("declared acquisition source changes are scoped, preserve prior history and cannot operate on stale chat revision",()=>{
 const current={...chat,source:"Site",messages:[...Array.from({length:310},(_,i)=>({...chat.messages[0],id:"prior-"+i})),...chat.messages]};
 const after=prepareCrmContactSource(current,actor,"Instagram",current.revision,now);
 assert.equal(after.source,"Instagram");assert.equal(after.updatedAt,current.updatedAt);
 assert.deepEqual(after.messages.slice(0,-1),current.messages);assert.equal(after.messages.at(-1).direction,"event");assert.equal(after.messages.at(-1).actor,actor.username);
 assert.equal(prepareCrmContactSource(current,actor,"Instagram",1,now),null);
 assert.equal(prepareCrmContactSource(current,actor,"inventada",current.revision,now),null);
 assert.equal(prepareCrmContactSource({...current,assignee:"other"},actor,"Instagram",current.revision,now),null);
 const existing=draft(base(),{...chat,source:"Site"}).next;
 const projected=additionalCrmReview(existing,[{...chat,source:"Instagram"}],companyId,actor,origin,now,{...caps,source:true}).items[0];
 assert.equal(projected.canSource,true);assert.equal(projected.acquisitionSource,"Site");assert.equal(projected.source,"Instagram");
 assert.equal(additionalCrmReview(existing,[{...chat,assignee:"other"}],companyId,actor,origin,now,{...caps,source:true}).items[0].canSource,undefined);
});
test("source write enforces number, account, exact opportunity and CAS, with no ERP or customer-facing writes",async()=>{
 const src=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/numero/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let state=base(),current=chat,duplicate=false,allowed=true,race=false,chatWrites=0,erpWrites=0;
 const route=runInNewContext(src+"\n({POST})",{NextResponse:{json:Response.json},NextRequest:Request,Headers,URL,process:{env:{}},CrmError,parseCrmAction,prepareCrmContactSource,prepareCrmAction,confirmedCrmAction,canReadChat,canWriteCrmChat,crmConversationOrigin,crmItemsForChat,stateSaveOutcome,chatAccess:()=>({companyId,actor,session:{role:"Atendente",companySlug:"fixture"}}),hasPermission:()=>allowed,assertActiveWhatsAppCompany:async()=>{},additionalChannel:v=>v,additionalWhatsAppChannels:["2","3","4"],evolutionConnection:async()=>({config:{instance:"fixture-1"}}),extraEvolutionConfig:(_c,ch)=>({instance:ch}),verifiedWhatsAppOrigin:async(_cfg,ch)=>ch==="2"?origin:ch==="principal"&&duplicate?{...origin,channel:ch}:null,readChat:async()=>current,
  changeChat:async(c,p,fn,ch)=>{assert.deepEqual([c,p,ch],[companyId,phone,"2"]);if(race)current={...current,revision:current.revision+1};const proposed=fn(current);if(!proposed)return {changed:false,chat:current};chatWrites++;current={...proposed,revision:current.revision+1};return {changed:true,chat:current};},
  getState:async()=>Response.json({state,canonicalCompanyId:companyId}),putState:async()=>{erpWrites++;throw Error("No ERP writes permitted");}});
 const url="https://fixture.test/api/atendimento/crm/numero",headers=new Headers({"X-Proar-Company-ID":companyId,"sec-fetch-site":"same-origin",origin:"https://fixture.test"});
 const post=body=>route.POST({headers,nextUrl:new URL(url),url,text:async()=>JSON.stringify(body)});
 const payload={...action(state),action:"source",source:"Instagram",channel:"2",account:origin.accountNumber,chatRevision:chat.revision,stateRevision:state._revision};
 for(const invalid of [{channel:"principal"},{account:"5517999990000"},{source:"inventada"},{key:"f".repeat(64)},{chatRevision:1},{stateRevision:2}])assert.ok([400,409].includes((await post({...payload,...invalid})).status));
 duplicate=true;assert.equal((await post(payload)).status,409);duplicate=false;
 allowed=false;assert.equal((await post(payload)).status,403);allowed=true;
 race=true;assert.equal((await post(payload)).status,409);race=false;assert.equal(chatWrites,0);
 const fresh={...payload,chatRevision:current.revision};
 const result=await post(fresh);assert.equal(result.status,200);assert.equal((await result.json()).source,"Instagram");
 assert.equal(chatWrites,1);assert.equal(erpWrites,0);assert.equal(current.messages.filter(m=>m.direction==="event").length,1);assert.deepEqual(current.messages.filter(m=>m.direction!=="event"),chat.messages);
 assert.equal((await post(fresh)).status,409);
 assert.equal((await (await post({...fresh,chatRevision:current.revision})).json()).replay,true);assert.equal(chatWrites,1);
});
