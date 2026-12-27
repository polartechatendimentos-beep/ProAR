import test from "node:test";
import assert from "node:assert/strict";
import {buildPostSaleContext,npsReadiness} from "../lib/proar-attendance-postsale.ts";
const now=new Date("2026-12-27T15:00:00Z"),phone="5517999992222";
const order={id:"OS-1",customerId:"C1",status:"Concluída",npsEnabled:true,trackingToken:"fixture_token_012345678901",clientSignature:"fixture",whatsappPhone:phone,whatsappConsent:true,completedAt:"2026-12-20T12:00:00Z",reminderEnabled:true,reminderDate:"2027-01-20"};
const fixture=()=>({customers:[{id:"C1",phone,status:"Ativo",name:"Teste"}],serviceOrders:[{...order}],moduleRecords:{Lembretes:[{id:"REM-1",serviceOrderId:"OS-1",date:"2027-01-20",status:"Pendente"}],PMOC:[{id:"PMOC-1",customerId:"C1",status:"Ativo",startsAt:"2026-01-01",expiresAt:"2027-01-15"}],Certames:[{id:"CTR-1",certameCustomerId:"C1",status:"Em vigência",date:"2026-01-01",endDate:"2027-01-15"}]}});
test("post-sale actions depend on exact consent, actual due dates and explicit access",()=>{
 const s=fixture(),context=buildPostSaleContext(s,phone,{pmoc:true,contracts:true},now);assert.equal(context.items.length,4);assert.doesNotMatch(JSON.stringify(context),/fixture_token|fixture/);
 s.serviceOrders[0].whatsappConsent=false;const restricted=buildPostSaleContext(s,phone,{pmoc:false,contracts:false},now);assert.equal(restricted.items.length,0);
 const g=fixture();g.moduleRecords.Lembretes[0].date="2027-01-21";assert.ok(!buildPostSaleContext(g,phone,{pmoc:true,contracts:true},now).items.some(i=>i.kind==="maintenance"));
});
test("survey readiness rejects missing, cross-tenant, stale snapshot and uncertain answers",()=>{
 const snapshot={companyId:"fixture",orderId:order.id,token:order.trackingToken,status:"Concluída",npsEnabled:true},answer={companyId:"fixture",orderId:order.id,score:3,answeredAt:"2026-12-26T12:00:00Z"};
 assert.equal(npsReadiness("fixture",order,snapshot,[],now),"ready");
 assert.equal(npsReadiness("fixture",order,snapshot,[answer],now),"priority");
 assert.equal(npsReadiness("fixture",order,snapshot,[{...answer,score:9}],now),"answered");
 assert.equal(npsReadiness("fixture",order,snapshot,null,now),"review");
 assert.equal(npsReadiness("fixture",order,{...snapshot,token:"other"},[],now),"review");
 assert.equal(npsReadiness("fixture",order,snapshot,[{...answer,companyId:"other"}],now),"review");
});
