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

test("historical lookup uses only completed orders explicitly linked to the same contact and address",()=>{
 const old={...order,id:"HISTORY1",status:"Concluída",checkOutAt:"2026-12-20T15:00:00Z",autonomousOriginChannel:origin.channel,autonomousOriginAccount:origin.accountNumber,autonomousOriginInstance:origin.instance};
 const unrelated={...old,id:"SECRET",address:"Outro condomínio 999",checkOutAt:previous};
 const s={...state,serviceOrders:[order,old,unrelated,{...old,id:"NO-CONSENT",whatsappConsent:false},{...old,id:"LEGACY",autonomousOriginInstance:undefined},{...old,id:"OTHER-ACCOUNT",autonomousOriginAccount:"5517991111111"}]};
 const p=run("CONSULTAR HISTÓRICO OS OS1 | "+address,s);
 assert.equal(p.key,"proar-ia:self-history");assert.match(p.reply,/1 atendimento/);assert.match(p.reply,/20\/12\/2026/);assert.doesNotMatch(p.reply,/SECRET|condomínio|HISTORY1/);
 assert.equal(run("CONSULTAR HISTÓRICO OS OS1 | "+address,{...s,serviceOrders:[order,old,{...old,customerId:"C2"}]}).key,"proar-ia:self-review");
});
test("equipment identity, warranty and location use only explicit unique OS links",()=>{
 const o={...order,equipmentIds:["EQ1"],unitId:"U1",sectorId:"S1"};
 const eq={id:"EQ1",customerId:"C1",status:"Ativo",unitId:"U1",sectorId:"S1",brand:"Gree",model:"GKC36EDXF-S6DNF6B",installationDate:"2026-06-22",warrantyMonths:12,serialNumber:"PRIVATE123"};
 const locations=[{id:"U1",customerId:"C1",status:"Ativo",name:"PRIVATE UNIT",hierarchyLevel:"Unidade"},{id:"S1",customerId:"C1",status:"Ativo",name:"PRIVATE SECTOR",hierarchyLevel:"Setor",parentId:"U1"}];
 const s={...state,customers:[{...customer,name:"Cliente fictício"}],serviceOrders:[o],moduleRecords:{Equipamentos:[eq],"Unidades e setores":locations}};
 const a=run("CONSULTAR EQUIPAMENTOS OS OS1 | "+address,s);assert.equal(a.key,"proar-ia:self-equipment");assert.match(a.reply,/Gree GKC36EDXF/);assert.doesNotMatch(a.reply,/PRIVATE|EQ1/);
 const w=run("CONSULTAR PRAZO GARANTIA OS OS1 | "+address,s);assert.equal(w.key,"proar-ia:self-warranty");assert.match(w.reply,/22\/06\/2027/);assert.match(w.reply,/não confirma cobertura/);assert.equal(w.handoff,true);
 const l=run("CONSULTAR LOCAL OS OS1 | "+address,s);assert.equal(l.key,"proar-ia:self-location");assert.match(l.reply,/unidade, setor/);assert.doesNotMatch(l.reply,/PRIVATE|\bU1\b|\bS1\b/);
 const wrong={...s,moduleRecords:{...s.moduleRecords,Equipamentos:[{...eq,customerId:"C2"}]}};assert.equal(run("CONSULTAR EQUIPAMENTOS OS OS1 | "+address,wrong).key,"proar-ia:self-review");
 assert.equal(run("CONSULTAR LOCAL OS OS1 | "+address,{...s,moduleRecords:{...s.moduleRecords,"Unidades e setores":[...locations,{...locations[0],customerId:"C2"}]}}).key,"proar-ia:self-review");
});
test("PMOC requires an exact linked active plan, dates and equipment share the OS, without claiming technical compliance",()=>{
 const o={...order,equipmentIds:["EQ1"]};
 const eq={id:"EQ1",customerId:"C1",status:"Ativo"};
 const plan={id:"P1",customerId:"C1",status:"Ativo",plannedVisitOrderId:"OS1",startsAt:"2026-01-01",expiresAt:"2027-01-01",periodicity:"Mensal",technicalResponsible:"Técnico de teste",equipmentIds:["EQ1"]};
 const s={...state,serviceOrders:[o],moduleRecords:{Equipamentos:[eq],PMOC:[plan]}};
 const p=run("CONSULTAR PMOC OS OS1 | "+address,s);assert.equal(p.key,"proar-ia:self-pmoc");assert.match(p.reply,/01\/01\/2027/);assert.match(p.reply,/não confirma a execução/);assert.doesNotMatch(p.reply,/Técnico de teste|P1/);
 for(const patch of [{plannedVisitOrderId:"OS2"},{expiresAt:"2026-01-02"},{equipmentIds:["EQ2"]},{technicalResponsible:123},{customerId:"C2"}])assert.equal(run("CONSULTAR PMOC OS OS1 | "+address,{...s,moduleRecords:{...s.moduleRecords,PMOC:[{...plan,...patch}]}}).key,"proar-ia:self-review");
});

test("plain reports about maintenance and new PMOC requests do not trigger identity challenges",()=>{
 assert.equal(run("A última manutenção foi há três meses"),null);
 assert.equal(run("Quero um plano PMOC para minha clínica"),null);
 assert.equal(run("Quando foi a última manutenção?").key,"proar-ia:self-identify:history");
});

test("pergunta natural sobre uma visita consulta programação real após prova de endereço, sem prometer chegada",()=>{
 const planned={...order,status:"Agendada",date:"2026-12-28",time:"14:30"};
 const base={...state,serviceOrders:[planned]};
 const history=[{id:"previous-address",direction:"in",origin,text:"Meu endereço é "+address,at:previous}];
 const q="Bom dia, consegue me confirmar o horário que vocês vêm?";
 const p=run(q,base,history);assert.equal(p.key,"proar-ia:self-appointment-status");assert.match(p.reply,/28\/12\/2026 às 14:30/);assert.match(p.reply,/não uma previsão de chegada/);assert.doesNotMatch(p.reply,/Fictícia|OS1/);
 const ask=run(q,base);assert.equal(ask.key,"proar-ia:self-appointment-identify");assert.doesNotMatch(ask.reply,/14:30|Fictícia|OS1/);
 const prompt={id:"prompt",direction:"out",actor:"local-assistant",assistantReplyKey:ask.key,origin,status:"accepted",deliveryStatus:"read",providerMessageId:"fixture",text:ask.reply,at:previous};
 assert.equal(run(address,base,[prompt]).key,"proar-ia:self-appointment-status");
 assert.equal(run("ok",base,[prompt]).key,"proar-ia:self-review");
 assert.equal(run(q,{...base,serviceOrders:[{...planned,time:"08:00"}]},history).key,"proar-ia:self-appointment-review");
 const late=run(q,{...base,serviceOrders:[{...planned,date:"2026-12-27"}]},history);
 assert.equal(late.handoff,true);assert.equal(late.followUpTask.sourceKey,"OS1");assert.equal(late.followUpTask.dueAt,now.toISOString());
 for(const changed of [{whatsappConsent:false},{whatsappPhone:"5517999996666"},{autonomousOriginChannel:"2"},{status:"Não agendada"}]){
  const plan=run(q,{...base,serviceOrders:[{...planned,...changed}]},history);assert.doesNotMatch(plan.reply,/14:30/);
 }
 assert.equal(run(q,{...base,serviceOrders:[planned,{...planned,id:"OS2"}]},history).key,"proar-ia:self-appointment-identify");
 assert.equal(run("quero agendar outro aparelho",base,history),null);
 assert.equal(run(q,base,[{...history[0],origin:{...origin,instance:"other"}}]),null);
});
