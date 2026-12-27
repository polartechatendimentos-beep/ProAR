import test from "node:test";
import assert from "node:assert/strict";
import {prepareCrmAction} from "../lib/chatdesk-crm.ts";
import {budgetLinkPayload,decideBudget} from "../lib/budget-link.ts";
import {planPublicQuoteApproval,persistedPublicQuoteOrder} from "../lib/proar-public-quote-conversion.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
const companyId="fixture",phone="5517999991234",origin={channel:"principal",instance:"fixture",accountNumber:"551721222806"},slug="fixture",now=new Date("2026-12-27T12:00:00Z"),token="fixture-token-123456789abcdefgh";
const chat={companyId,phone,name:"Cliente ficticio",sector:"Comercial",stage:"Em atendimento",assignee:"",revision:2,botPaused:false,optOut:false,requests:[],updatedAt:now.toISOString(),messages:[{id:"demand",text:"Orçamento para instalar ar condicionado",direction:"in",origin,at:"2026-12-27T11:50:00Z"}]};
const settings={companyId,botEnabled:true,botTestPhone:phone,botActivatedAt:"2026-12-27T11:00:00Z",autonomous:{enabled:true,bookingEnabled:false,quoteConversionEnabled:true,serviceIds:["SRV-1"],table:"Padrão"}};
function fixture(){
 const base={customers:[{id:"CLI-1",name:"Cliente QA",status:"Ativo",phone,address:"Rua Fictícia, 12, Centro"}],serviceOrders:[],moduleRecords:{Serviços:[{id:"SRV-1",name:"Instalação",status:"Ativo",value:150,cost:50}]},_revision:1};
 const created=prepareCrmAction(base,chat,{action:"draft",phone},now),state=created.next,q=state.moduleRecords.Orçamentos[0];
 Object.assign(q,{status:"Enviado",endDate:"2027-01-10",value:150,purchaseItems:[{id:"SRV-1",description:"Instalação",kind:"Serviço",quantity:1,unitValue:150}]});
 const payload=budgetLinkPayload(q,{id:companyId,name:"Empresa ficticia"},token),p=decideBudget(payload,{decision:"Aprovado",name:"Cliente QA",authorizeWorkOrder:true},"2026-12-27","2026-12-27T11:59:00Z");
 const c={...chat,messages:[...chat.messages,{id:"sent",direction:"out",origin,text:"Segue a proposta https://"+slug+".proar.online/orcamento/"+token,actor:"operador",status:"accepted",providerMessageId:"fixture-ack",deliveryStatus:"read",at:"2026-12-27T11:55:00Z"}]};
 return {state,p,c};
}
test("persisted explicit acceptance before conversion, no schedule or financial operation, replay one exact order",()=>{
 const {state,p,c}=fixture(),first=planPublicQuoteApproval(state,c,settings,p,origin,slug,now);
 assert.equal(first.stage,"approval");assert.equal(first.next.moduleRecords.Orçamentos[0].status,"Aprovado");assert.equal(first.next.serviceOrders.length,0);
 const actor={username:"proar-ia",can:()=>true};
 const saved=prepareOperationalState(state,first.next,actor,now.toISOString());
 const second=planPublicQuoteApproval(saved,c,settings,p,origin,slug,now);
 assert.equal(second.stage,"convert");
 const verified=prepareOperationalState(saved,second.next,actor,now.toISOString()),order=verified.serviceOrders[0];
 assert.equal(order.status,"Aberta");assert.equal(order.date,"");assert.equal(order.time,"");assert.equal(order.tech,"");
 assert.equal(persistedPublicQuoteOrder(verified,p),order.id);assert.equal(planPublicQuoteApproval(verified,c,settings,p,origin,slug,now).stage,"converted");
 assert.ok(!verified.moduleRecords.Financeiro?.length);assert.ok(!verified.moduleRecords.Vendas?.length);assert.deepEqual(state.serviceOrders,[]);
});
test("default off, no separate consent, unverified link, different account or intervention all block",()=>{
 const {state,p,c}=fixture(),run=(s=settings,chat=c,payload=p,source=origin)=>planPublicQuoteApproval(state,chat,s,payload,source,slug,now);
 assert.equal(run({...settings,autonomous:{...settings.autonomous,quoteConversionEnabled:false}}),null);
 assert.equal(run({...settings,botTestPhone:"5517999990000"}),null);
 assert.equal(run(settings,c,{...p,decision:{...p.decision,openWorkOrder:undefined}}),null);
 assert.equal(run(settings,{...c,botPaused:true}),null);
 assert.equal(run(settings,{...c,assignee:"human"}),null);
 assert.equal(run(settings,{...c,optOut:true}),null);
 assert.equal(run(settings,c,p,{...origin,accountNumber:"5517999990000"}),null);
 for(const change of [{deliveryStatus:undefined},{text:"https://different.proar.online/orcamento/"+token},{text:"https://fixture.proar.online/orcamento/other"},{providerMessageId:undefined}]){
  const changed=structuredClone(c);Object.assign(changed.messages.at(-1),change);assert.equal(run(settings,changed),null);
 }
});
