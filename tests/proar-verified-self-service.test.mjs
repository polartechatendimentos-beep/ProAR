import test from "node:test";
import assert from "node:assert/strict";
import {planVerifiedSelfService} from "../lib/proar-verified-self-service.ts";
const now=new Date("2026-12-28T16:00:00Z"),at=now.toISOString(),previous=new Date(now-10000).toISOString(),companyId="fixture",phone="5517999990000",origin={channel:"principal",instance:"fictional",accountNumber:"551721222806"},address="Rua Fictícia, 123 Centro";
const customer={id:"C1",phone,status:"Ativo"},order={id:"OS1",customerId:"C1",address,status:"Técnico a caminho",whatsappPhone:phone,whatsappConsent:true},state={customers:[customer],serviceOrders:[order],moduleRecords:{}},settings={companyId,botEnabled:true,botTestPhone:phone,autonomous:{enabled:true,selfServiceEnabled:true}},chat={companyId,phone,stage:"Em atendimento",messages:[],assignee:"",optOut:false,botPaused:false};
const run=(text,s=state,history=[],settingsValue=settings)=>{const event={id:"request",direction:"in",text,origin,at};return planVerifiedSelfService(s,settingsValue,{...chat,messages:[...history,event]},event,now);};
test("status lookup never exposes address, other customer or custom status; requires exact OS and address",()=>{
 const ask=run("Qual o status da ordem de serviço?");assert.equal(ask.key,"proar-ia:self-identify:status");assert.doesNotMatch(ask.reply,/OS1|Fictícia/);
 const valid=run("CONSULTAR STATUS OS OS1 | "+address);assert.equal(valid.key,"proar-ia:self-status");assert.match(valid.reply,/técnico a caminho/);assert.doesNotMatch(valid.reply,/Fictícia/);
 for(const s of [{...state,customers:[customer,{...customer,id:"C2"}]},{...state,serviceOrders:[{...order,customerId:"C2"}]},{...state,serviceOrders:[{...order,status:"PRIVATE CUSTOM LABEL"}]},{...state,serviceOrders:[{...order,whatsappPhone:"5517999996666"}]}])assert.equal(run("CONSULTAR STATUS OS OS1 | "+address,s).key,"proar-ia:self-review");
 assert.equal(run("CONSULTAR STATUS OS OS1 | Rua Errada 999").key,"proar-ia:self-review");
 const prompt={id:"prompt",direction:"out",actor:"local-assistant",assistantReplyKey:ask.key,origin,status:"accepted",deliveryStatus:"read",providerMessageId:"fixture",text:ask.reply,at:previous};
 assert.equal(run("OS1 | "+address,state,[prompt]).key,"proar-ia:self-status");
 const first={id:"earlier",direction:"in",origin,text:"Qual o status da OS OS1?",at:previous},askId=run(first.text);assert.match(askId.reply,/OS OS1, pode me informar o endereço/);assert.equal(run(address,state,[first,{...prompt,text:askId.reply}]).key,"proar-ia:self-status");
 assert.equal(run("OS1 | "+address,state,[{...prompt,origin:{...origin,instance:"other"}}]),null);
 assert.equal(run("CONSULTAR STATUS OS OS1 | "+address,state,[],{...settings,botTestPhone:""}),null);
});
test("return task links original completed OS without approving warranty or scheduling",()=>{
 const closed={...order,status:"Concluída",checkOutAt:previous};
 const plan=run("CONSULTAR GARANTIA OS OS1 | "+address,{...state,serviceOrders:[closed]});
 assert.equal(plan.key,"proar-ia:self-return");assert.equal(plan.handoff,true);assert.equal(plan.followUpTask.sourceKey,"OS1");assert.match(plan.reply,/não confirmei cobertura/);assert.equal(state.serviceOrders.length,1);
});
test("financial balance limited to exact title and verified address; no payment claim for open title",()=>{
 const title={id:"T1",customerId:"C1",serviceOrderId:"OS1",transactionType:"Receber",value:100,status:"Em aberto",dueDate:"2026-12-30"};
 const s={...state,moduleRecords:{Financeiro:[title]}};
 const p=run("CONSULTAR VENCIMENTO OS OS1 | "+address,s);assert.equal(p.key,"proar-ia:self-payment-balance");assert.match(p.reply,/100,00/);assert.match(p.reply,/30\/12\/2026/);assert.doesNotMatch(p.reply,/T1|Fictícia/);
 assert.equal(run("CONSULTAR PAGAMENTO OS OS1 | "+address,s).handoff,true);
 assert.equal(run("CONSULTAR VENCIMENTO OS OS1 | "+address,{...s,moduleRecords:{Financeiro:[title,{...title,id:"T2"}]}}).key,"proar-ia:self-review");
});
