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

import {applyOperationalCommand,financialAccountBalance} from "../lib/operational-ledger.ts";
import {monthlyCommissions} from "../lib/commissions.ts";
test("fluxo integrado fictício: proposta aprovada, uma OS, uma cobrança aberta, baixa e comissão uma vez",()=>{
 const {state,p,c}=fixture();
 const actor={username:"gestor.fixture",can:()=>true};
 const prepared=planPublicQuoteApproval(state,c,settings,p,origin,slug,now);
 const approved=prepareOperationalState(state,prepared.next,actor,now.toISOString());
 const converted=planPublicQuoteApproval(approved,c,settings,p,origin,slug,now);
 const withOrder=prepareOperationalState(approved,converted.next,actor,now.toISOString());
 assert.equal(planPublicQuoteApproval(withOrder,c,settings,p,origin,slug,now).stage,"converted");
 assert.equal(withOrder.serviceOrders.length,1);
 const closed=structuredClone(withOrder);
 Object.assign(closed.serviceOrders[0],{status:"Concluída",date:"2026-12-27",tech:"Técnico fictício",fieldBilling:{mode:"confirmed",amount:150,method:"Pix"}});
 const completed=prepareOperationalState(withOrder,closed,actor,now.toISOString());
 const retry=prepareOperationalState(completed,structuredClone(completed),actor,now.toISOString());
 const title=retry.moduleRecords.Financeiro.filter(row=>row.serviceOrderId===retry.serviceOrders[0].id);
 assert.equal(title.length,1);assert.equal(title[0].value,150);assert.equal(title[0].status,"Em aberto");
 const report=s=>monthlyCommissions({orders:s.serviceOrders,sales:[],employees:[{name:"Técnico fictício",commissionPercent:10}],financial:s.moduleRecords.Financeiro,ledger:s.moduleRecords["Razão financeiro"],month:"2026-12",today:"2026-12-27"})[0];
 assert.equal(financialAccountBalance("BANK",retry.moduleRecords["Razão financeiro"]),0);assert.equal(report(retry).eligibleCommission,0);assert.equal(report(retry).pendingCommission,15);
 const cmd={action:"settle",recordId:title[0].id,idempotencyKey:"settle-fixture-proposal",data:{principal:150,accountId:"BANK",method:"Pix",paymentDate:"2026-12-27"}};
 const payment=applyOperationalCommand(retry,cmd,actor,now.toISOString()).state;
 const repeat=applyOperationalCommand(payment,cmd,actor,now.toISOString());assert.equal(repeat.replay,true);
 assert.equal(financialAccountBalance("BANK",repeat.state.moduleRecords["Razão financeiro"]),150);
 assert.equal(repeat.state.moduleRecords.Financeiro[0].settlementHistory.length,1);assert.equal(report(repeat.state).eligibleCommission,15);assert.equal(report(repeat.state).eligibleCount,1);
});
