import {test} from "node:test";
import assert from "node:assert/strict";
import {ownerAttendanceQueue,ownerAttendanceNps} from "../lib/mobile-owner-attendance.ts";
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
 let role="Técnico",permitted=true,query=0,active=true;
 const access={companyId,session:{username:"qa",companyId,role},actor:{admin:true}};
 const route=runInNewContext(src+"\n({GET})",{NextResponse:{json:Response.json},chatAccess:()=>({...access,session:{...access.session,role}}),ownerSummaryAllowed,hasPermission:()=>permitted,sessionCompany:s=>({ok:s.companyId===companyId}),assertActiveWhatsAppCompany:async c=>{assert.equal(c,companyId);if(!active)throw Error("Inativa");},evolutionConnection:async()=>({config:{instance:"main"}}),chatSettings:async()=>null,extraEvolutionConfig:()=>null,additionalWhatsAppChannels:["2","3","4"],verifiedWhatsAppOrigin:async()=>origin,scanUnifiedChannel,listFullVisibleChats:async c=>{assert.equal(c,companyId);query++;return {items:[chat("5517999991111")],hasMore:false,nextOffset:1};},masterDatabaseConfig:()=>({url:"https://fixture.test",key:"fixture-key"}),databaseFetch:async url=>{assert.ok(url.includes(npsCompanyPrefix(companyId)));query++;return Response.json([]);},npsCompanyPrefix,ownerAttendanceQueue,ownerAttendanceNps,Date});
 assert.equal((await route.GET({})).status,403);role="Administrador";permitted=false;assert.equal((await route.GET({})).status,403);assert.equal(query,0);permitted=true;active=false;assert.equal((await route.GET({})).status,503);assert.equal(query,0);active=true;
 const res=await route.GET({});assert.equal(res.status,200);const data=await res.json();assert.equal(data.companyId,companyId);assert.equal(query,2);assert.equal(data.queue.verified,1);assert.equal(data.satisfaction.available,true);assert.ok(!JSON.stringify(data).includes("5517999991111"));assert.ok(!JSON.stringify(data).includes("Preciso de instalação"));
});
