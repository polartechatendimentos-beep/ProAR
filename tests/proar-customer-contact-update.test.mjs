import test from "node:test";
import assert from "node:assert/strict";
import {parseCustomerContactUpdate,prepareCustomerContactProposal,prepareConfirmedCustomerContactUpdate,prepareStaffCustomerContactProposal,persistedCustomerContactUpdate} from "../lib/proar-customer-contact-update.ts";
const companyId="fixture",phone="5517999990001",origin={channel:"2",instance:"fixture",accountNumber:"5517999990002"},now=Date.parse("2026-12-26T21:00:00Z"),at=new Date(now).toISOString(),requestId="12345678-1234-1234-1234-123456789abc",customer={id:"C1",name:"Fictício",phone,whatsapp:phone,status:"Ativo",units:0,email:"before@example.invalid",doc:"documento",creditLimit:1000},state={_revision:7,customers:[customer],serviceOrders:[],moduleRecords:{"Unidades e setores":[]}};
const inbound={id:"source",direction:"in",origin,at,text:"ATUALIZAR CADASTRO | EMAIL | novo@example.invalid"};
const chat={companyId,phone,channelId:"2",name:"Fictício",sector:"Geral",stage:"Em atendimento",assignee:"",optOut:false,botPaused:true,revision:1,requests:[],messages:[inbound],updatedAt:at};
const actor={canEdit:true,holderVerified:true,username:"reviewer"};
const offer=()=>prepareCustomerContactProposal(state,companyId,chat,origin,inbound,requestId,now,true);
const confirmation=(proposal)=>({...chat,messages:[inbound,{id:"local:source",direction:"out",actor:"local-assistant",origin,at:new Date(now+1000).toISOString(),status:"accepted",assistantReplyKey:"cadastro:proposta:"+proposal.reference,text:"Confirme os dados propostos"},{id:"confirm",direction:"in",origin,at:new Date(now+2000).toISOString(),text:"CONFIRMO CADASTRO "+proposal.reference}]});
test("only explicit structured contact data accepted, not phone, CNPJ, credit or a partial address",()=>{
 assert.deepEqual(parseCustomerContactUpdate(inbound.text),{email:"novo@example.invalid"});
 assert.equal(parseCustomerContactUpdate("ATUALIZAR CADASTRO | CPF | 123"),null);assert.equal(parseCustomerContactUpdate("ATUALIZAR CADASTRO | TELEFONE | 17999999999"),null);
 assert.equal(parseCustomerContactUpdate("ATUALIZAR CADASTRO | ENDEREÇO | Rua X"),null);
 const address=parseCustomerContactUpdate("ATUALIZAR CADASTRO | ENDEREÇO | Rua A | 12 | Centro | Mirassol | SP | 15130-000");
 assert.equal(address.zipCode,"15130000");assert.equal(address.street,"Rua A");
});
test("exact verified holder creates only a draft; matching accepted offer and explicit confirmation prepare one CAS-ready update",()=>{
 const proposal=offer();assert.ok(proposal);assert.equal(state.customers[0].email,"before@example.invalid");
 const valid=confirmation(proposal),result=prepareConfirmedCustomerContactUpdate(state,companyId,valid,proposal,"confirm",actor,now+3000);
 assert.ok(result);assert.equal(result.next.customers[0].email,"novo@example.invalid");assert.equal(result.next.customers[0].doc,"documento");assert.equal(result.next.customers[0].creditLimit,1000);assert.equal(result.expectedRevision,7);assert.equal(state.customers[0].email,"before@example.invalid");
});
test("blocks missing role or holder, wrong tenant/origin, stale revision/field, generic yes, expiry and opt-out",()=>{
 const proposal=offer(),valid=confirmation(proposal),run=(s=state,c=valid,a=actor,p=proposal,t=now+3000)=>prepareConfirmedCustomerContactUpdate(s,companyId,c,p,"confirm",a,t);
 assert.equal(prepareCustomerContactProposal(state,companyId,chat,origin,inbound,requestId,now,false),null);
 assert.equal(run(state,valid,{...actor,canEdit:false}),null);assert.equal(run(state,valid,{...actor,holderVerified:false}),null);
 assert.equal(run({...state,_revision:8}),null);assert.equal(run({...state,customers:[{...customer,email:"someone@example.invalid"}]}),null);
 assert.equal(run(state,{...valid,optOut:true}),null);assert.equal(run(state,{...valid,companyId:"wrong"}),null);
 assert.equal(run(state,{...valid,messages:valid.messages.map(m=>m.id==="confirm"?{...m,text:"sim"}:m)}),null);
 assert.equal(run(state,valid,actor,proposal,now+16*60_000),null);
 assert.equal(run(state,valid,actor,{...proposal,reference:"1234567890"}),null);
});
test("multi-unit company address must be manually reviewed; no guessing branch",()=>{
 const m={...inbound,text:"ATUALIZAR CADASTRO | ENDEREÇO | Rua A | 12 | Centro | Mirassol | SP | 15130000"};
 assert.equal(prepareCustomerContactProposal({...state,customers:[{...customer,units:2}]},companyId,{...chat,messages:[m]},origin,m,requestId,now,true),null);
});

test("staff proposal must be actually accepted from same authenticated operator and exact generated text, then confirmed by customer",()=>{
 const p=prepareStaffCustomerContactProposal(state,companyId,chat,origin,inbound,requestId,now,"reviewer",true);
 assert.ok(p);assert.match(p.proposalText,/novo@example.invalid/);
 const c=confirmation(p);Object.assign(c.messages[1],{id:"manual-request",actor:"reviewer",text:"*Equipe PolarTech — Administrador:*\n"+p.proposalText,providerMessageId:"synthetic-acceptance"});
 const result=prepareConfirmedCustomerContactUpdate(state,companyId,c,p,"confirm",actor,now+3000);
 assert.ok(result);assert.equal(persistedCustomerContactUpdate(result.next,p),true);
 const nameOnly=structuredClone(c);nameOnly.messages[1].text="*Equipe PolarTech:*\n"+p.proposalText;
 assert.ok(prepareConfirmedCustomerContactUpdate(state,companyId,nameOnly,p,"confirm",actor,now+3000));
 const brand=structuredClone(c);brand.messages[1].text="*Operador Fictício - Polartech ❄️:*\n"+p.proposalText;
 assert.ok(prepareConfirmedCustomerContactUpdate(state,companyId,brand,p,"confirm",actor,now+3000));
 assert.equal(persistedCustomerContactUpdate(state,p),false);
 for(const change of [{actor:"someone-else"},{providerMessageId:undefined},{text:"Outro endereço. CONFIRMO CADASTRO "+p.reference},{status:"unknown"}]){
  const bad=structuredClone(c);Object.assign(bad.messages[1],change);
  assert.equal(prepareConfirmedCustomerContactUpdate(state,companyId,bad,p,"confirm",actor,now+3000),null);
 }
 const m={...inbound,text:"ATUALIZAR CADASTRO | ENDEREÇO | Rua A | 12 | Centro | Mirassol | SP | 15130000"};
 assert.equal(prepareStaffCustomerContactProposal({...state,serviceOrders:[{id:"OS1",customerId:"C1",status:"Agendada"}]},companyId,{...chat,messages:[m]},origin,m,requestId,now,"reviewer",true),null);
});
