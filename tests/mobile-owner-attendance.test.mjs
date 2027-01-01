import {test} from "node:test";
import assert from "node:assert/strict";
import {ownerAttendanceQueue,ownerAttendanceNps,ownerNpsCoverage} from "../lib/mobile-owner-attendance.ts";
import {npsRecordId} from "../lib/service-order-nps.ts";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {ownerSummaryAllowed} from "../lib/mobile-owner-summary.ts";
import {scanUnifiedChannel} from "../lib/chatdesk-unified-scan.ts";
import {npsCompanyPrefix} from "../lib/service-order-nps.ts";
import {defaultServiceLevel} from "../lib/chatdesk-service-level.ts";
const companyId="fixture",now=new Date("2027-01-01T15:00:00Z"),origin={channel:"principal",instance:"main",accountNumber:"551721222806"},other={channel:"2",instance:"commercial",accountNumber:"5517996736274"};
const chat=(phone,o=origin,overrides={})=>({companyId,channelId:o.channel==="principal"?undefined:o.channel,phone,sector:"Geral",stage:"Novo contato",messages:[{id:"m1",direction:"in",text:"Preciso de instalação",at:"2027-01-01T14:00:00Z",origin:o}],revision:1,updatedAt:"2027-01-01T14:00:00Z",...overrides});
const source=(o,items,overrides={})=>({channel:o.channel,origin:o,state:"scanned",snapshot:{channel:o.channel,items,pages:1,failed:false,unstable:false,hasMore:false,...overrides}});
test("painel conta contatos e conversas distintas, ignora origens alheias e resposta humana; SLA útil é comprovado",()=>{
 const a="5517999991111",b="5517999992222",c="5517999993333",d="5517999994444";
 const repliedChat=chat(b);repliedChat.messages.push({id:"r",direction:"out",text:"Respondido",at:"2027-01-01T14:30:00Z",origin,actor:"qa",status:"accepted"});
 const result=ownerAttendanceQueue([source(origin,[chat(a),repliedChat,chat(c,origin,{optOut:true}),chat(d,origin,{companyId:"other"})]),source(other,[chat(a,other)])],companyId,now,defaultServiceLevel,[{day:5,opens:"08:00",closes:"18:00"}]);
 assert.equal(result.waiting,2);assert.equal(result.uniqueContacts,1);assert.equal(result.verified,4);assert.equal(result.over30,2);assert.equal(result.review,1);assert.equal(result.complete,false);
 const noCalendar=ownerAttendanceQueue([source(origin,[chat(a)])],companyId,now);
 assert.equal(noCalendar.over30,null);assert.equal(noCalendar.slaUnknown,1);
 const duplicate=ownerAttendanceQueue([source(origin,[chat(a)]),source({...other,accountNumber:origin.accountNumber},[])],companyId,now);
 assert.equal(duplicate.available,false);assert.equal(duplicate.waiting,null);assert.equal(duplicate.channels[0].state,"conflict");
 const partial=ownerAttendanceQueue([source(origin,[],{hasMore:true})],companyId,now);assert.equal(partial.waiting,null);assert.equal(partial.complete,false);
});
test("NPS apenas respostas válidas únicas da própria empresa e mês BRT, sem comentários ou clientes",()=>{
 const row=(order,score,at="2027-01-01T13:00:00Z",company=companyId)=>({id:npsRecordId(company,order),payload:{companyId:company,orderId:order,score,answeredAt:at,comment:"privado",client:"privado"}});
 const result=ownerAttendanceNps([row("A",10),row("B",6),row("OLD",10,"2027-01-01T01:00:00Z"),row("C",8),row("C",8),row("F",10,"2027-01-02T13:00:00Z"),row("X",5,undefined,"other")],companyId,now);
 assert.equal(result.count,2);assert.equal(result.average,8);assert.equal(result.score,0);assert.equal(result.review,4);assert.equal(result.complete,false);assert.ok(!JSON.stringify(result).includes("privado"));
 assert.equal(ownerAttendanceNps([],companyId,now).average,null);
 assert.equal(ownerAttendanceNps(null,companyId,now).available,false);
 assert.equal(ownerAttendanceNps(Array.from({length:501},(_,i)=>row("ID"+i,10)),companyId,now).complete,false);
});

test("endpoint nega técnico/gestor sem permissão, consulta só empresa assinada e retorna apenas agregados",async()=>{
 const src=stripTypeScriptTypes(await readFile(new URL("../app/api/mobile/owner-attendance/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let role="Técnico",permitted=true,query=0,active=true,cohortState={_companyId:companyId,serviceOrders:[],customers:[],moduleRecords:{}};
 const access={companyId,session:{username:"qa",companyId,role},actor:{admin:true}};
 const route=runInNewContext(src+"\n({GET})",{NextResponse:{json:Response.json},chatAccess:()=>({...access,session:{...access.session,role}}),ownerSummaryAllowed,hasPermission:()=>permitted,sessionCompany:s=>({ok:s.companyId===companyId}),assertActiveWhatsAppCompany:async c=>{assert.equal(c,companyId);if(!active)throw Error("Inativa");},evolutionConnection:async()=>({config:{instance:"main"}}),chatSettings:async()=>null,extraEvolutionConfig:()=>null,additionalWhatsAppChannels:["2","3","4"],verifiedWhatsAppOrigin:async()=>origin,scanUnifiedChannel,listFullVisibleChats:async c=>{assert.equal(c,companyId);query++;return {items:[chat("5517999991111")],hasMore:false,nextOffset:1};},masterDatabaseConfig:()=>({url:"https://fixture.test",key:"fixture-key"}),databaseFetch:async url=>{query++;if(url.includes("id=like."+npsCompanyPrefix(companyId)))return Response.json([]);assert.ok(url.includes("id=in.("));const o=cohortState.serviceOrders[0];if(url.includes(serviceTrackingId(companyId,o.id)))return Response.json([{id:serviceTrackingId(companyId,o.id),payload:publicServiceProjection(cohortState,companyId,o.id,o.trackingToken)}]);assert.ok(url.includes(npsRecordId(companyId,o.id)));return Response.json([{id:npsRecordId(companyId,o.id),payload:{companyId,orderId:o.id,score:9,answeredAt:now.toISOString(),comment:"privado"}}]);},npsCompanyPrefix,npsRecordId,serviceTrackingId,ownerAttendanceQueue,ownerAttendanceNps,ownerNpsCoverage,loadAutonomousState:async()=>({state:cohortState}),validTrackingId:()=>true,Date:class extends Date{constructor(...args){super(...(args.length?args:[now.toISOString()]));}}});
 assert.equal((await route.GET({})).status,403);role="Administrador";permitted=false;assert.equal((await route.GET({})).status,403);assert.equal(query,0);permitted=true;active=false;assert.equal((await route.GET({})).status,503);assert.equal(query,0);active=true;
 const res=await route.GET({});assert.equal(res.status,200);const data=await res.json();assert.equal(data.companyId,companyId);assert.equal(query,2);assert.equal(data.queue.verified,1);assert.equal(data.satisfaction.available,true);assert.equal(data.coverage.completed,0);assert.equal(data.coverage.responsePct,null);assert.ok(!JSON.stringify(data).includes("5517999991111"));assert.ok(!JSON.stringify(data).includes("Preciso de instalação"));
 cohortState.serviceOrders.push({id:"OS-1",status:"Concluída",npsEnabled:true,trackingToken:"token-teste-1234567890",checkOutAt:"2027-01-01T14:00:00Z",clientSignature:"assinatura",client:"privado"});
 const filled=await (await route.GET({})).json();
 assert.equal(filled.coverage.completed,1);assert.equal(filled.coverage.responsePct,100);assert.equal(filled.satisfaction.count,0);assert.ok(!JSON.stringify(filled).includes("privado"));assert.ok(!JSON.stringify(filled).includes("token-teste"));
});

import {publicServiceProjection,serviceTrackingId} from "../lib/proar-service-tracking-proof.ts";
test("cobertura de NPS compara somente OS concluídas no mês BRT com prova e resposta vinculada",()=>{
 const order=(id,enabled=true,at="2027-01-01T12:00:00Z")=>({id,status:"Concluída",npsEnabled:enabled,trackingToken:"token-valid-123456789-"+id,checkOutAt:at,clientSignature:"assinatura fictícia",client:"privado",service:"serviço privado"});
 const A=order("A"),B=order("B"),C=order("C",false),old=order("OLD",true,"2027-01-01T01:00:00Z"),D={...order("D"),status:"Agendada"};
 const state={_companyId:companyId,serviceOrders:[A,B,C,old,D]};
 const snaps=[A,B,old].map(o=>({id:serviceTrackingId(companyId,o.id),payload:publicServiceProjection(state,companyId,o.id,o.trackingToken)}));
 const answer=(o,at="2027-01-01T13:00:00Z")=>({id:npsRecordId(companyId,o.id),payload:{companyId,orderId:o.id,score:10,answeredAt:at,comment:"privado"}});
 let result=ownerNpsCoverage(state,snaps,[answer(A),answer(old)],companyId,now);
 assert.equal(result.completed,3);assert.equal(result.enabled,2);assert.equal(result.answered,1);assert.equal(result.coveragePct,67);assert.equal(result.responsePct,50);assert.equal(result.complete,true);
 assert.ok(!JSON.stringify(result).includes("privado"));
 result=ownerNpsCoverage(state,snaps,[answer(A,"2027-01-01T11:00:00Z"),answer(old)],companyId,now);
 assert.equal(result.complete,false);assert.equal(result.responsePct,null);assert.equal(result.coveragePct,null);
 result=ownerNpsCoverage(state,snaps.filter(x=>x.id!==serviceTrackingId(companyId,B.id)),[answer(A)],companyId,now);
 assert.equal(result.enabled,1);assert.equal(result.responsePct,null);
 assert.equal(ownerNpsCoverage(state,snaps,null,companyId,now).enabled,null);
 assert.equal(ownerNpsCoverage({...state,_companyId:"other"},snaps,[],companyId,now).available,false);
 assert.equal(ownerNpsCoverage(state,snaps,Array(501).fill(answer(A)),companyId,now).responsePct,null);
 assert.equal(ownerNpsCoverage({...state,serviceOrders:[...state.serviceOrders,{...B,checkOutAt:null}]},snaps,[],companyId,now).complete,false);
});
