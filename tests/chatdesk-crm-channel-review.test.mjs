import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {additionalCrmReview} from "../lib/chatdesk-crm-channel-review.ts";
import {crmItemsForChat,prepareCrmAction,CrmError,parseCrmAction} from "../lib/chatdesk-crm.ts";
const stamp=new Date("2026-12-31T15:00Z");
const companyId="fixture-company",phone="5517999991234",origin={channel:"2",instance:"fixture-2",accountNumber:"551721222806"};
const actor={username:"qa",admin:false,canWrite:true,sectors:["Comercial"],writeSectors:["Comercial"]};
const chat={companyId,channelId:"2",phone,name:"Cliente",sector:"Comercial",stage:"Novo contato",assignee:"",messages:[{id:"m1",direction:"in",text:"Orçamento para instalar um ar",at:stamp.toISOString(),origin}],revision:1,requests:[]};
const customer={id:"CLI-1",name:"CLIENTE CADASTRADO",status:"Ativo",phone:"(17) 99999-1234"};
const state={customers:[customer],serviceOrders:[],moduleRecords:{},_revision:1,_companyId:companyId};
test("additional CRM reviews only verified account and visible company/channel; no action or historical raw data",()=>{
 const review=additionalCrmReview(state,[chat,{...chat,companyId:"other"},{...chat,channelId:undefined},{...chat,sector:"Financeiro"},{...chat,phone:"5517999995678",messages:[{...chat.messages[0],origin:undefined}]}],companyId,actor,origin,stamp);
 assert.equal(review.reviewCount,1);assert.equal(review.items.length,1);
 assert.equal(review.items[0].customerName,customer.name);assert.equal(review.items[0].stage,"qualified");
 assert.match(review.items[0].key,/^2:/);assert.equal("history" in review.items[0],false);
 assert.equal("canDraft" in review.items[0],false);
 assert.equal("canConvert" in review.items[0],false);
 assert.equal(additionalCrmReview(state,[chat],companyId,actor,{...origin,accountNumber:"5517999990000"},stamp).items.length,0);
});
test("same phone does not import principal or absent-provenance quote",()=>{
 const draft=prepareCrmAction(state,chat,{action:"draft",phone,key:crmItemsForChat(state,chat,{draft:true,source:true,convert:true},stamp)[0].key},stamp);
 const stored=draft.next.moduleRecords.Orçamentos[0];
 const matching={...stored,value:500,status:"Enviado"};
 for(const q of [{...matching,crmOriginChannel:"principal",crmOriginInstance:"wrong"},{...matching,crmOriginChannel:undefined,crmOriginAccount:undefined,crmOriginInstance:undefined}]){
  const review=additionalCrmReview({...state,moduleRecords:{"Orçamentos":[q]}},[chat],companyId,actor,origin,stamp);
  assert.equal(review.items.length,1);assert.equal(review.items[0].budgetId,undefined);assert.equal(review.items[0].value,undefined);
 }
 const matchingReview=additionalCrmReview({...state,moduleRecords:{"Orçamentos":[matching]}},[chat],companyId,actor,origin,stamp);
 assert.equal(matchingReview.items[0].budgetId,matching.id);assert.equal(matchingReview.items[0].value,500);
});
test("an additional channel tag can never fall through to the principal write parser",()=>{
 for(const action of ["draft","convert","source"])assert.throws(()=>parseCrmAction({action,phone,channel:"2"}),/apenas para consulta/);
});
test("additional CRM GET refuses mismatched or duplicated account and rejects unapproved scope",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let duplicate=false,permitted=true,read=0;
 const deps={NextResponse:{json:Response.json},URL,Headers,process:{env:{}},CrmError,parseCrmAction,chatAccess:()=>({companyId,actor,session:{companySlug:"fixture"}}),hasPermission:()=>permitted,assertActiveWhatsAppCompany:async()=>{},evolutionConnection:async()=>({config:{instance:"principal"}}),additionalWhatsAppChannels:["2","3","4"],additionalChannel:v=>v,extraEvolutionConfig:(_c,ch)=>({instance:ch}),verifiedWhatsAppOrigin:async(_cfg,ch)=>ch==="2"?origin:ch==="principal"&&duplicate?{...origin,channel:ch}:null,additionalCrmReview,listFullVisibleChats:async(c,a,o,n,ch)=>{assert.equal(c,companyId);assert.equal(ch,"2");read++;return {items:[chat],hasMore:true,nextOffset:20};},getState:async()=>Response.json({state,canonicalCompanyId:companyId})};
 const route=runInNewContext(source+"\n({GET,POST})",deps);
 const req=(channel="2",account=origin.accountNumber)=>({headers:new Headers({"X-Proar-Company-ID":companyId}),nextUrl:new URL("https://fixture.test/api/atendimento/crm?report=additional&channel="+channel+"&account="+account)});
 const res=await route.GET(req());assert.equal(res.status,200);const data=await res.json();assert.equal(data.scope.channel,"2");assert.equal(data.items[0].phone,phone);assert.equal(data.hasMore,true);
 assert.equal((await route.GET(req("principal"))).status,400);
 assert.equal((await route.GET(req("2","5517999990000"))).status,409);
 duplicate=true;assert.equal((await route.GET(req())).status,409);duplicate=false;
 permitted=false;assert.equal((await route.GET(req())).status,403);assert.equal(read,1);
});
