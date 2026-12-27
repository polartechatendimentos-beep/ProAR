import test from "node:test";
import assert from "node:assert/strict";
import {iaCoverage} from "../lib/proar-ia-coverage.ts";
const companyId="SIM",account="551721222806",origin={channel:"principal",instance:"test-only",accountNumber:account},now=new Date("2026-12-26T20:00:00Z"),at="2026-12-26T19:00:00Z",replyAt="2026-12-26T19:01:00Z";
const incoming={id:"in",direction:"in",origin,at,text:"Quero agendar"};
const delivered={id:"local:in",direction:"out",origin,at:replyAt,text:"Resposta fictícia",actor:"local-assistant",providerMessageId:"test-id",status:"accepted",deliveryStatus:"delivered"};
const chat=(n,messages,extra={})=>({companyId,phone:"55179999900"+String(n).padStart(2,"0"),messages,assignee:"",botPaused:false,optOut:false,stage:"Em atendimento",...extra});
test("coverage counts conversations not messages; accepted/pending is not delivery, human and unsafe cases are separate",()=>{
 const chats=[chat(1,[incoming,delivered]),chat(2,[incoming,{...delivered,deliveryStatus:undefined}]),chat(3,[incoming,{...delivered,actor:"human"}]),chat(4,[incoming],{optOut:true}),chat(5,[{...incoming,text:"Cheiro de queimado"}]),chat(6,[{...incoming,origin:undefined}]),chat(7,[incoming,delivered,{...incoming,id:"new",at:"2026-12-26T19:03:00Z"}]),chat(8,[incoming,delivered],{companyId:"OTHER"}),chat(9,[incoming,delivered],{channelId:"2"}),chat(10,[{...incoming,at:"2026-12-24T19:00:00Z"}])];
 const r=iaCoverage(companyId,chats,null,false,1,now);
 assert.deepEqual(r,{total:7,eligible:4,unverified:1,exceptions:2,human:1,awaiting:2,deliveredByIA:1,bookingVerified:null,coveragePercent:25,partial:false});
 assert.doesNotMatch(JSON.stringify(r),/551799999|Resposta fictícia/);
 assert.equal(iaCoverage(companyId,chats,null,true,1,now).coveragePercent,null);
});
test("mixed origins, repeated conversation rows and edited/hidden messages are not counted as verified",()=>{
 for(const rows of [[chat(1,[incoming,{...delivered,origin:{...origin,instance:"wrong"}}])],[chat(1,[incoming,delivered]),chat(1,[incoming,delivered])],[chat(1,[incoming,{...delivered,hiddenLocally:{at,by:"test"}}])],[chat(1,[incoming,{...delivered,editedAt:at}])]]){
  const r=iaCoverage(companyId,rows,null,false,1,now);assert.equal(r.unverified,1);assert.equal(r.deliveredByIA,0);assert.equal(r.coveragePercent,null);
 }
});
test("booking confirmation is counted separately only with matching operative record and delivered response",()=>{
 const offer="test-offer",orderId="OS-CHAT-"+offer,order={id:orderId,source:"ProAR IA",autonomousOfferId:offer,customerId:"C1",createdAt:replyAt,status:"Cliente confirmado",appointmentConfirmation:"Confirmado"};
 const mark={id:"proar-ia-booking:"+offer,direction:"event",actor:"ProAR IA",at:replyAt,text:"OS registrada"};
 const reply={...delivered,assistantReplyKey:"proar-ia:booked",text:"Visita agendada "+orderId};
 const c=chat(1,[incoming,mark,reply],{orderId});
 const state={customers:[{id:"C1",phone:c.phone,status:"Ativo"}],serviceOrders:[order],moduleRecords:{}};
 const r=iaCoverage(companyId,[c],state,false,1,now);assert.equal(r.bookingVerified,1);assert.equal(r.deliveredByIA,1);
 for(const orders of [[{...order,status:"Cancelada"}],[{...order,customerId:"C2"}],[order,order],[]]){
  assert.equal(iaCoverage(companyId,[c],{...state,serviceOrders:orders},false,1,now).bookingVerified,0);
 }
 assert.equal(iaCoverage(companyId,[{...c,messages:[incoming,reply]}],state,false,1,now).bookingVerified,0);
 assert.equal(iaCoverage(companyId,[{...c,messages:[incoming,mark,{...reply,deliveryStatus:"failed"}]}],state,false,1,now).bookingVerified,0);
});

test("recorded transfer is not counted as wholly automated when later resumed",()=>{
 const c=chat(1,[incoming,{...delivered,assistantDisposition:"handoff"},{...incoming,id:"new",at:"2026-12-26T19:03:00Z"},{...delivered,id:"local:new",at:"2026-12-26T19:04:00Z"}],{assignee:"",botPaused:false});
 const r=iaCoverage(companyId,[c],null,false,1,now);
 assert.equal(r.human,1);assert.equal(r.deliveredByIA,0);assert.equal(r.coveragePercent,0);
});
