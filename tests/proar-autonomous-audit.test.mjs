import test from "node:test";
import assert from "node:assert/strict";
import {autonomousAudit} from "../lib/proar-autonomous-audit.ts";
const now=new Date("2026-12-26T20:20:00Z"),at="2026-12-26T20:00:00Z",company="a",phone="5517999990001",offer="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const msg=(id,key,status,extra={})=>({id,actor:"local-assistant",direction:"out",assistantReplyKey:key,status,at,text:"SENSITIVE",...extra});
const chat={companyId:company,phone,messages:[msg("1","proar-ia:price","accepted",{providerMessageId:"p1"}),msg("2","proar-ia:offer","accepted",{providerMessageId:"p2",deliveryStatus:"delivered"}),msg("3","proar-ia:booked","unknown"),msg("4","proar-ia:booking-review","blocked-context",{direction:"event"}),msg("5","proar-ia:price","processing"),msg("6","legacy","accepted"),msg("old","proar-ia:price","accepted",{at:"2026-12-24T00:00:00Z"})]};
const settings={botEnabled:true,botTestPhone:phone,autonomous:{enabled:true,bookingEnabled:true,table:"Padrão",serviceIds:["S1"]}};
const state={customers:[],moduleRecords:{},serviceOrders:[{id:"OS-CHAT-"+offer,source:"ProAR IA",autonomousOfferId:offer,createdAt:at,status:"Cliente confirmado",date:"2026-12-28",time:"08:00",client:"SEGREDO"},{id:"OS1",source:"Operador",createdAt:at}]};
test("monitor counts provider outcomes separately from recorded OS, masks contact and excludes cross-company/legacy messages",()=>{
 const r=autonomousAudit(company,[chat,chat,{...chat,companyId:"b"},{...chat,channelId:"2"}],true,settings,state,1,now);
 assert.equal(r.counts.price,2);assert.equal(r.counts.offer,1);assert.equal(r.counts.booking,1);
 assert.equal(r.deliveries.accepted,1);assert.equal(r.deliveries.delivered,1);assert.equal(r.deliveries.blocked,1);assert.equal(r.deliveries.unknown,2);
 assert.equal(r.bookedOrders,1);assert.equal(r.orders[0].id,"OS-CHAT-"+offer);assert.equal(r.partial,true);assert.match(r.events[0].contact,/0001$/);
 assert.doesNotMatch(JSON.stringify(r),/5517999990001|SENSITIVE|SEGREDO/);
});
test("missing ERP is unknown, not zero; older events only in longer range",()=>{
 const r=autonomousAudit(company,[chat],false,settings,null,7,now);assert.equal(r.bookedOrders,null);assert.equal(r.counts.price,3);assert.equal(r.orders.length,0);
});

test("monitor separates choosing an alternative from a recorded human transfer and counts reason without message text",()=>{
 const origin={channel:"principal",accountNumber:"551721222806",instance:"test-only"};
 const c={...chat,messages:[
  msg("wait","proar-ia:no-slot","accepted",{providerMessageId:"A",origin,assistantDisposition:"continue"}),
  msg("ask","proar-ia:review","accepted",{providerMessageId:"B",origin,assistantDisposition:"continue"}),
  msg("data","proar-ia:schedule-info","accepted",{providerMessageId:"C",origin,assistantDisposition:"handoff"}),
  msg("risk","urgent","accepted",{providerMessageId:"D",origin,assistantDisposition:"handoff"}),
  msg("tech","tecnico:dialogo:frio:equipe","accepted",{providerMessageId:"E",origin,assistantDisposition:"handoff"}),
  msg("duplicate","proar-ia:existing","accepted",{providerMessageId:"F",origin,assistantDisposition:"handoff"}),
  msg("unknown","proar-ia:schedule-info","accepted",{providerMessageId:"G",origin}),
  msg("legacy","proar-ia:booking-review","unknown")
 ]};
 const r=autonomousAudit(company,[c,{...c,companyId:"OTHER"}],false,settings,state,1,now);
 assert.equal(r.counts.waiting,2);assert.equal(r.counts.handoff,5);
 assert.deepEqual(r.handoffReasons,{safety:1,existingOrder:1,customerData:1,schedule:0,technical:1,commercial:0,complaint:0,competency:0,general:0});
 assert.doesNotMatch(JSON.stringify(r),/SENSITIVE|551721222806|5517999990001/);
});
