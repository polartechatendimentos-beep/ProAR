import test from "node:test";
import assert from "node:assert/strict";
import {groupUnifiedCrm,unifiedCrmIndicators,unifiedStaffQuoteReviews} from "../lib/chatdesk-crm-unified.ts";
const principal={key:"a",channel:"principal",accountNumber:"551721222806",phone:"5517999990001",customerId:"CLI-1",customerName:"Cliente",service:"Instalação",stage:"qualified",originVerified:true};
const secondary={...principal,key:"b",channel:"2",accountNumber:"5517996736274"};
test("same customer and service across channels is flagged without discarding either conversation",()=>{
 const groups=groupUnifiedCrm([principal,secondary,secondary]);
 assert.equal(groups.length,1);
 assert.equal(groups[0].possibleDuplicate,true);
 assert.equal(groups[0].rows.length,2);
 assert.equal(unifiedCrmIndicators(groups).customers,1);
 assert.equal(unifiedCrmIndicators(groups).review,1);
 const one=groupUnifiedCrm([principal,secondary],"2:5517996736274");
 assert.equal(one.length,1);assert.equal(one[0].rows[0].channel,"2");
 assert.equal(one[0].possibleDuplicate,false);
 const two=groupUnifiedCrm([principal,{...secondary,service:"PMOC"}]);
 assert.equal(two.length,2);assert.equal(unifiedCrmIndicators(two).customers,1);
 const separate=groupUnifiedCrm([principal,{...principal,key:"c"}]);
 assert.equal(separate.length,2);
});
test("same confirmed OS is counted once; inconsistent values are excluded",()=>{
 const a={...principal,budgetId:"ORC-1",orderId:"OS-1",stage:"converted",value:123.45};
 const b={...secondary,orderId:"OS-1",stage:"converted"};
 const groups=groupUnifiedCrm([a,b]);assert.equal(groups.length,1);
 assert.equal(unifiedCrmIndicators(groups).valueCents,12345);
 assert.equal(groups[0].rows.length,2);
 const conflict=groupUnifiedCrm([a,{...b,value:99}]);
 assert.equal(conflict[0].conflictingRecord,true);assert.equal(unifiedCrmIndicators(conflict).valueCents,0);
 const other=groupUnifiedCrm([a,{...b,budgetId:"ORC-2",orderId:"OS-2",value:99}]);
 assert.equal(other.length,2);assert.equal(unifiedCrmIndicators(other).valueCents,22245);
});
test("unknown origin excluded and filters must preserve exact account and records",()=>{
 assert.equal(groupUnifiedCrm([{...principal,originVerified:false}]).length,0);
 assert.equal(groupUnifiedCrm([principal,secondary],"2:5517999999999").length,0);
 assert.equal(groupUnifiedCrm([principal,secondary],"all","INSTALAÇÃO").length,1);
 assert.equal(groupUnifiedCrm([principal,secondary],"all","não encontrado").length,0);
});

test("unified route verifies tenant, physical account, permissions and returns only projected rows",async()=>{
 const {readFile}=await import("node:fs/promises"),{stripTypeScriptTypes}=await import("node:module"),{runInNewContext}=await import("node:vm");
 const {scanUnifiedChannel}=await import("../lib/chatdesk-unified-scan.ts");
 const {crmConversationOrigin}=await import("../lib/proar-crm-evidence.ts");
 const src=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const cid="empresa-teste",state={_companyId:cid,_revision:1,customers:[],serviceOrders:[],moduleRecords:{}};
 const physical={principal:{channel:"principal",accountNumber:"551721222806",instance:"p"},"2":{channel:"2",accountNumber:"5517996736274",instance:"s"}};
 let duplicate=false,allowed=true,reads=[];
 const chat=(scope,phone,origin=physical[scope])=>({companyId:cid,channelId:scope==="principal"?undefined:scope,phone,revision:1,messages:[{direction:"in",id:"evt",at:"2027-01-01T11:00:00Z",text:"privado que não deve retornar",origin}],updatedAt:"2027-01-01T11:00:00Z"});
 const env={NextResponse:{json:Response.json},process:{env:{}},chatAccess:()=>({companyId:cid,actor:{admin:true},session:{companySlug:"fixture",role:"Administrador"}}),hasPermission:()=>allowed,assertActiveWhatsAppCompany:async()=>{},getState:async()=>Response.json({canonicalCompanyId:cid,state}),evolutionConnection:async()=>({config:{instance:"p"}}),extraEvolutionConfig:(_c,ch)=>ch==="2"||ch==="3"?{instance:ch}:null,additionalWhatsAppChannels:["2","3","4"],unifiedMaxPages:6,scanUnifiedChannel,crmConversationOrigin,
  verifiedWhatsAppOrigin:async(_config,scope)=>scope==="3"?{channel:"3",instance:"x"}:scope==="2"&&duplicate?{...physical["2"],accountNumber:physical.principal.accountNumber}:physical[scope],
  listFullVisibleChats:async(company,actor,offset,size,scope)=>{reads.push([company,scope||"principal",offset]);return {items:[chat(scope||"principal","5517999990001"),chat(scope||"principal","5517999990002",{...physical[scope||"principal"],accountNumber:"5517000000000"}),chat(scope||"principal","5517999990003"),{...chat(scope||"principal","5517999990004"),companyId:"outra"}],hasMore:false,nextOffset:4};},
  canReadChat:(_actor,c)=>!c.phone.endsWith("0003"),crmItemsForChat:(_state,c,caps)=>{assert.equal(caps.draft,false);assert.equal(caps.convert,false);return [{...principal,key:c.channelId||"p",phone:c.phone,customerName:"Registro fictício",originVerified:true,history:["não retornar"],canDraft:true}];},CrmError:class extends Error{},URL,Date};
 const {GET}=runInNewContext(src+"\n({GET})",env);
 const req=(company=cid)=>({headers:new Headers({"X-Proar-Company-ID":company}),nextUrl:new URL("https://fixture.test/api/atendimento/crm?report=unified&depth=2")});
 assert.equal((await GET(req("outra"))).status,403);
 allowed=false;assert.equal((await GET(req())).status,403);allowed=true;
 const result=await (await GET(req())).json();
 assert.equal(result.items.length,2);assert.ok(result.items.every(row=>!row.history&&!row.canDraft));
 assert.ok(result.channels.find(c=>c.channel==="3").state==="unavailable");
 assert.ok(result.channels.find(c=>c.channel==="2").reviewCount===1);
 assert.ok(reads.every(([company])=>company===cid));
 duplicate=true;reads=[];const conflict=await (await GET(req())).json();assert.equal(conflict.items.length,0);assert.equal(reads.length,0);assert.equal(conflict.channels.filter(c=>c.state==="conflict").length,2);
});

test("visão unificada oferece retorno somente ao número único da proposta e não duplica vínculos incertos",()=>{
 const a={...principal,stage:"sent",budgetId:"ORC-1",staffQuoteReview:{dueAt:"2027-01-01T13:00:00Z",review:"link-and-consent"}};
 assert.equal(unifiedStaffQuoteReviews(groupUnifiedCrm([a])).length,1);
 assert.equal(unifiedStaffQuoteReviews(groupUnifiedCrm([a,{...a,key:"b",channel:"2",accountNumber:secondary.accountNumber}])).length,0);
 assert.equal(unifiedStaffQuoteReviews(groupUnifiedCrm([{...a,stage:"approved"}])).length,0);
 assert.equal(unifiedStaffQuoteReviews(groupUnifiedCrm([{...a,originVerified:false}])).length,0);
});
