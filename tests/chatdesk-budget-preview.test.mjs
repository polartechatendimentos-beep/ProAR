import assert from "node:assert/strict";
import { test } from "node:test";
import { chatBudgetPreviews, chatCustomerContext } from "../lib/chatdesk-actions.ts";
import { budgetVersion } from "../lib/chatdesk-budget-version.ts";
import { budgetPdf } from "../lib/chatdesk-budget-pdf.ts";
import { compareChatBudgets } from "../lib/chatdesk-budget-comparison.ts";

const phone = "5517999990000";
function fixture() {
  const revision = {
    id: "ORC-002", customerId: "C1", reference: "Revisão 2", status: "Enviado",
    value: 2500, endDate: "2026-12-20", paymentMethod: "À vista",
    purchaseItems: [
      { description: "Instalação sala", quantity: 2, unitOfMeasure: "aparelho", unitValue: 500, priceRule: "Tabela comercial" },
      { description: "Instalação recepção", quantity: 1, unitValue: 800 },
      { description: "Instalação arquivo", quantity: 1, unitValue: 700 },
    ],
    paymentInstallments: Array.from({length: 10}, () => ({value: 277.5})),
  };
  return {
    customers: [{id:"C1", phone}], moduleRecords: {"Orçamentos":[
      {...revision, id:"ORC-001", status:"Substituído", reference:"Revisão 1"},
      {...revision, id:"ORC-003", customerId:"C2"},
      revision,
    ]},
    serviceOrders: [
      {id:"OS-1", customerId:"C1", sourceBudgetId:"ORC-002"},
      {id:"OS-2", customerId:"C2", sourceBudgetId:"ORC-002"},
      {id:"OS-3", customerId:"C1", sourceBudgetId:"ORC-001"},
    ],
  };
}

test("compara revisão com original substituída sem reativar envio nem expor outro cliente", () => {
  const state = fixture();
  const original = state.moduleRecords["Orçamentos"][0];
  original.purchaseItems = [original.purchaseItems[0]];
  original.value = 1000;
  original.paymentInstallments = [];
  const history = chatBudgetPreviews(state, phone, false, true);
  assert.deepEqual(history.map(row => row.id), ["ORC-001", "ORC-002"]);
  const active = chatBudgetPreviews(state, phone);
  assert.deepEqual(active.map(row => row.id), ["ORC-002"]);
  const diff = compareChatBudgets(history[0], active[0]);
  assert.deepEqual(diff.total, {before:1000, after:2500});
  assert.equal(diff.reference.after,"Revisão 2");
  assert.equal(diff.added.length,2);
  assert.equal(diff.removed.length,0);
  assert.deepEqual(diff.installments.after, Array(10).fill(27750));
});

test("a prévia preserva escopo, revisão e as duas condições financeiras gravadas", () => {
  const result=chatBudgetPreviews(fixture(),phone);
  assert.equal(result.length,1);
  const [budget]=result;
  assert.equal(budget.id,"ORC-002");
  assert.equal(budget.reference,"Revisão 2");
  assert.equal(budget.validUntil,"2026-12-20");
  assert.equal(budget.paymentMethod,"À vista");
  assert.equal(budget.total,2500);
  assert.equal(budget.scope.length,3);
  assert.equal(budget.scope.reduce((sum,line)=>sum+(line.quantity||0),0),4);
  assert.deepEqual(budget.scope[0],{description:"Instalação sala",quantity:2,unit:"aparelho",unitValue:500,priceRule:"Tabela comercial"});
  assert.equal(budget.scope[1].unit,"");
  assert.deepEqual(budget.installments,Array(10).fill(27750));
  assert.equal(budget.installments.reduce((sum,line)=>sum+line,0),277500);
});

test("o identificador de origem só expõe OS do mesmo cliente quando autorizadas", () => {
  assert.deepEqual(chatBudgetPreviews(fixture(),phone,true)[0].orderIds,["OS-1"]);
  assert.deepEqual(chatBudgetPreviews(fixture(),phone,false)[0].orderIds,[]);
  const state=fixture();
  state.customers.push({id:"C9",phone});
  assert.deepEqual(chatBudgetPreviews(state,phone,true),[]);
});

test("descontos aparecem na revisão e no PDF sem reduzir quantidades ou mudar as condições gravadas", () => {
  const state = fixture();
  const [original] = chatBudgetPreviews(state, phone);
  const revision = state.moduleRecords["Orçamentos"][2];
  revision.purchaseItems[0].discountPercent = 10;
  revision.discount = 50;
  const [budget] = chatBudgetPreviews(state, phone);
  assert.equal(budget.scope[0].quantity, 2);
  assert.equal(budget.scope[0].discountPercent, 10);
  assert.equal(budget.discount, 50);
  assert.equal(budget.total, original.total);
  assert.deepEqual(budget.installments, original.installments);
  assert.notEqual(budgetVersion(budget), budgetVersion(original));
  const pdf = Buffer.from(budgetPdf(budget, "Cliente fictício")).toString("latin1");
  assert.match(pdf, /Desconto: 10%/);
  assert.match(pdf, /Desconto geral: R\$ 50,00/);
  assert.match(pdf, /277,50/);
});

test("a revisão separa serviço opcional no PDF e mantém as duas opções de pagamento", () => {
  const state = fixture();
  const [original] = chatBudgetPreviews(state, phone);
  state.moduleRecords["Orçamentos"][2].purchaseItems.push({
    description: "Limpeza adicional", kind: "Serviço", optional: true, quantity: 1, unitValue: 200,
  });
  const [budget] = chatBudgetPreviews(state, phone);
  assert.equal(budget.scope.at(-1).optional, true);
  assert.equal(budget.total, 2500);
  assert.equal(budget.installments.reduce((sum, value) => sum + value, 0), 277500);
  assert.notEqual(budgetVersion(budget), budgetVersion(original));
  const pdf = Buffer.from(budgetPdf(budget, "Cliente fictício")).toString("latin1");
  assert.ok(pdf.indexOf("fora do total") >= 0);
  assert.ok(pdf.indexOf("Limpeza adicional") > pdf.indexOf("fora do total"));
});

test("uma parcela inválida impede a emissão de proposta com total parcial", () => {
  const state = fixture();
  const revision = state.moduleRecords["Orçamentos"][2];
  const [before] = chatBudgetPreviews(state,phone);
  for (const value of [undefined, "277,50", -1, 0.001, Infinity]) {
    revision.paymentInstallments[6] = {value};
    assert.deepEqual(chatBudgetPreviews(state,phone),[]);
  }
  revision.paymentInstallments[6] = {value:277.50};
  const [restored] = chatBudgetPreviews(state,phone);
  assert.equal(budgetVersion(restored),budgetVersion(before));
  revision.paymentInstallments[6] = {value:278.50};
  const [changed] = chatBudgetPreviews(state,phone);
  assert.notEqual(budgetVersion(changed),budgetVersion(before));
  assert.deepEqual(changed.scope,before.scope);
  assert.equal(changed.total,2500);
  assert.equal(changed.installments.reduce((a,b)=>a+b,0),277600);
  assert.match(Buffer.from(budgetPdf(changed,"Cliente fictício")).toString("latin1"),/Total parcelado: R\$ 2\.776,00/);
});

test("a revisão longa conserva as linhas após a 50ª na prévia, versão e PDF", () => {
  const state=fixture(), revision=state.moduleRecords["Orçamentos"][2];
  revision.purchaseItems=Array.from({length:65},(_,i)=>({description:"Servico "+(i+1),quantity:1}));
  const [original]=chatBudgetPreviews(state,phone);
  revision.purchaseItems[64].description="Ajuste final";
  const [updated]=chatBudgetPreviews(state,phone);
  assert.equal(updated.scopeComplete,true);
  assert.equal(updated.scope.length,65);
  assert.notEqual(budgetVersion(original),budgetVersion(updated));
  const pdf=Buffer.from(budgetPdf(updated,"Cliente fictício")).toString("latin1");
  assert.match(pdf,/Ajuste final/);
  assert.match(pdf,/Total parcelado: R\$ 2\.775,00/);
  for (const invalid of [[null],[{description:"  "}],{}]) {
    revision.purchaseItems=invalid;
    const [incomplete]=chatBudgetPreviews(state,phone);
    assert.equal(incomplete.scopeComplete,false);
    assert.throws(()=>budgetPdf(incomplete,"Cliente fictício"),/escopo incompleto/);
  }
});

test("o diagnóstico identifica a linha da revisão que precisa de descrição", () => {
  const state=fixture(), revision=state.moduleRecords["Orçamentos"][2];
  revision.purchaseItems[1].description=" ";
  const [invalid]=chatBudgetPreviews(state,phone);
  assert.match(invalid.scopeIssue,/item 2 /);
  revision.purchaseItems[1].description="Instalação recepção";
  const [valid]=chatBudgetPreviews(state,phone);
  assert.equal(valid.scopeComplete,true);
  assert.equal("scopeIssue" in valid,false);
});

test("a revisão preserva unidade e regra comercial completas", () => {
  const state = fixture();
  const item = state.moduleRecords["Orçamentos"][2].purchaseItems[0];
  item.unitOfMeasure = "conjunto de equipamentos da sala A";
  item.priceRule = "Condição comercial para a revisão ".repeat(6) + "A";
  const [original] = chatBudgetPreviews(state, phone);
  assert.equal(original.scope[0].unit, item.unitOfMeasure);
  assert.equal(original.scope[0].priceRule, item.priceRule);
  item.priceRule = item.priceRule.slice(0, -1) + "B";
  const [updated] = chatBudgetPreviews(state, phone);
  assert.notEqual(budgetVersion(original), budgetVersion(updated));
  assert.equal(updated.total, 2500);
  assert.deepEqual(updated.installments, Array(10).fill(27750));
});

test("histórico exibe apenas produtos de OS concluída do cliente e da unidade selecionados", async () => {
  const {chatCustomerContext} = await import("../lib/chatdesk-actions.ts");
  const catalogItems = [{kind:"Produto",name:"Capacitor",quantity:2,cost:70}, {kind:"Serviço",name:"Limpeza",quantity:1}, null];
  const order = {id:"A", customerId:"C1",unit:"Sul", status:"Concluída",catalogItems};
  const state = {customers:[{id:"C1",name:"Teste",phone}],moduleRecords:{}, serviceOrders:[
    order,{...order,id:"B",status:"Aberta"},{...order,id:"C",unit:"Norte"},{...order,id:"D",customerId:"C2"}]};
  const context = chatCustomerContext(state,phone,{unit:"Sul"});
  assert.deepEqual(context.orders.map(row=>[row.id,row.recordedParts]),[["A",[{name:"Capacitor",quantity:2}]],["B",[]]]);
  assert.deepEqual(chatCustomerContext({...state,serviceOrders:[]},phone).orders,[]);
});

test("última intervenção considera checkout, filtros e ordens além da quinta posição", async () => {
  const {chatCustomerContext} = await import("../lib/chatdesk-actions.ts");
  const base = {customerId:"C1",unit:"Sul",equipmentIds:["EQ"],date:"2026-12-01",tech:"Técnica A",status:"Concluída"};
  const state = {customers:[{id:"C1",name:"Teste",phone}],moduleRecords:{},serviceOrders:[
    {...base,id:"final",checkOutAt:"2026-12-12T15:00:00Z"},
    {...base,id:"antiga",date:"2026-12-09"}, {...base,id:"outro",equipmentIds:["EQ2"],date:"2026-12-13"},
    ...Array.from({length:6},(_,i)=>({...base,id:String(i),status:"Aberta",date:"2026-12-20"}))]};
  const result = chatCustomerContext(state,phone,{unit:"Sul",equipmentId:"EQ"});
  assert.equal(result.orders.some(row=>row.id==="final"),false);
  assert.equal(result.latestCompleted.id,"final");
  assert.equal(result.latestCompleted.tech,"Técnica A");
  assert.equal(chatCustomerContext(state,phone,{unit:"Norte"}).latestCompleted,undefined);
  assert.equal(chatCustomerContext({...state,serviceOrders:[]},phone).latestCompleted,undefined);
});

test("197 identifica equipe por equipamento e conta uma participação por OS", async () => {
  const {chatCustomerContext} = await import("../lib/chatdesk-actions.ts");
  const base = {customerId:"C",equipmentIds:["EQ"],unit:"Sul",status:"Concluída",employeeId:"A",tech:"Ana"};
  const state = {customers:[{id:"C",phone}],moduleRecords:{
    Equipamentos:[{id:"EQ",customerId:"C"}], "Funcionários":[{id:"B",name:"Bia"}]
  },serviceOrders:[
    {...base,id:"1",date:"2026-11-01",technicianIds:["A","B","B"]},
    {...base,id:"2",date:"2026-12-01"}, {...base,id:"3",unit:"Norte"},
    {...base,id:"4",customerId:"Outro"}, {...base,id:"5",equipmentIds:["Outro"]},
    {...base,id:"6",status:"Aberta"}
  ]};
  const filters = {unit:"Sul",equipmentId:"EQ"};
  assert.deepEqual(chatCustomerContext(state,phone,filters).equipmentTechnicians,[
    {key:"id:A",name:"Ana",visits:2,latestOrder:"2"}, {key:"id:B",name:"Bia",visits:1,latestOrder:"1"}
  ]);
  assert.deepEqual(chatCustomerContext(state,phone).equipmentTechnicians,[]);
  assert.deepEqual(chatCustomerContext({...state,serviceOrders:[]},phone,filters).equipmentTechnicians,[]);
});

test("pergunta pela unidade somente com múltiplas unidades visíveis do mesmo cadastro", () => {
  const state = fixture();
  state.serviceOrders.forEach((order, index) => { order.unit = ["Centro", "Outro cliente", "Centro"][index]; });
  const question = () => chatCustomerContext(state, phone).unitQuestion;
  assert.equal(question(), undefined);
  state.serviceOrders[2].unit = "Norte";
  assert.match(question(), /Qual unidade/);
  assert.doesNotMatch(question(), /Centro|Norte|Outro cliente/);
  assert.equal(chatCustomerContext(state, "5517999991111").unitQuestion, undefined);
  assert.equal(chatCustomerContext({...state, serviceOrders: []}, phone).unitQuestion, undefined);
  state.customers.push({id:"C3", phone});
  assert.equal(question(), undefined);
});

test("184 e 187: ficha do aparelho selecionado e ambientes observados em OS individuais", () => {
  const state = fixture();
  state.moduleRecords.Equipamentos = Array.from({length:7}, (_, i) => ({id:"E"+i,customerId:"C1"}));
  state.serviceOrders = ["Sala A","Sala B","Sala B","Sala compartilhada"].map((room,i) => ({
    id:"OS"+i, customerId:"C1", equipmentIds:i === 3 ? ["E6","E5"] : ["E6"],
    status:"Concluída", unit:"Sul", room, date:"2026-12-0"+(i+1), time:"10:00"
  }));
  const lookup = () => chatCustomerContext(state,phone,{equipmentId:"E6"});
  assert.deepEqual(lookup().equipment.map(row=>row.id), ["E6"]);
  assert.deepEqual(lookup().roomHistory.map(row=>[row.room,row.orderId]), [["Sala B","OS2"],["Sala A","OS0"]]);
  state.moduleRecords.Equipamentos = [];
  assert.deepEqual(lookup().equipment,[]);
  assert.deepEqual(lookup().roomHistory,[]);
});

test("59: confirmação exige local da OS mesmo quando o cadastro tem outro endereço", async () => {
  const {prepareDeskAction} = await import("../lib/chatdesk-actions.ts");
  const state = fixture();
  state.customers[0].address = "Sede fictícia";
  const order = {id:"OS-A",customerId:"C1",service:"Manutenção",status:"Agendada",date:"2027-01-15",time:"09:00",address:""};
  state.serviceOrders = [order];
  const now = new Date("2027-01-10T12:00:00Z");
  const prepare = () => prepareDeskAction(state,{kind:"confirmation",fields:["OS-A"]},"00000000-0000-4000-8000-000000000059",now);
  assert.throws(prepare,/endereço na OS/);
  order.address = " Unidade fictícia B ";
  const result = prepare();
  assert.match(result.summary,/Unidade fictícia B/);
  assert.doesNotMatch(result.summary,/Sede fictícia/);
  const context = chatCustomerContext(state,phone,{},now);
  assert.equal(context.customer.address,"Sede fictícia");
  assert.equal(context.orders[0].executionAddress,"Unidade fictícia B");
});

test("166: reprogramação preserva o veículo e rejeita uso simultâneo por outra equipe", async () => {
  const {prepareDeskAction} = await import("../lib/chatdesk-actions.ts");
  const state = fixture();
  state.moduleRecords["Funcionários"] = [{id:"T1",name:"Equipe A"}];
  const original = {id:"OS-A",customerId:"C1",vehicleId:"V1",employeeId:"T1",tech:"Equipe A",status:"Agendada",date:"2027-01-14",time:"08:00",durationMinutes:60};
  const other = {...original,id:"OS-B",customerId:"C2",employeeId:"T2",tech:"Equipe B",date:"2027-01-15",time:"09:00"};
  state.serviceOrders = [original,other];
  const move = time => prepareDeskAction(state,{kind:"reschedule",fields:["OS-A","2027-01-15",time,"60","T1"]},"00000000-0000-4000-8000-000000000166",new Date("2027-01-10T12:00:00Z"));
  assert.throws(()=>move("09:30"),/Conflito de agenda com OS-B/);
  assert.equal(original.date,"2027-01-14");
  assert.equal(move("10:00").record.vehicleId,"V1");
  other.vehicleId = "V2";
  assert.equal(move("09:30").record.time,"09:30");
  other.vehicleId = "V1";
  other.status = "Cancelada";
  assert.equal(move("09:30").record.time,"09:30");
});

test("7/8 e 99: referência explícita seleciona a visita e remarcação suspende texto de confirmação", async () => {
  const {queueVisitNotice,parseAppointmentReply,confirmedVisitMessage} = await import("../lib/chatdesk-actions.ts");
  const state = fixture(), now = new Date("2027-01-15T12:00:00Z");
  const base = {customerId:"C1",date:"2027-01-15",status:"Cliente confirmado",time:"11:00"};
  state.serviceOrders = [{...base,id:"OS-A"}, {...base,id:"OS-B",time:"12:00"}];
  const notice = text => queueVisitNotice(state,{phone,orderId:"OS-B",queueActivity:{incoming:{text,at:now.toISOString()}}},now);
  assert.deepEqual(notice("REAGENDAR #os-a"),{startsAt:"2027-01-15T14:00:00.000Z",requestedChange:true});
  assert.equal(notice("reagendar OS-A ou OS-B"),undefined);
  assert.equal(notice("reagendar OS-C"),undefined);
  assert.deepEqual(parseAppointmentReply("REAGENDAR #os-a"),{orderId:"OS-A",status:"Reagendamento solicitado"});
  assert.ok(confirmedVisitMessage(base,now));
  assert.equal(confirmedVisitMessage({...base,appointmentConfirmation:"Reagendamento solicitado"},now),undefined);
});

test("180: inclui pendências da véspera além das três próximas visitas e distingue a remarcação", () => {
  const state = fixture(), now = new Date("2027-01-10T15:00:00Z");
  state.serviceOrders = ["13:00","14:00","15:00","08:00","09:00","10:00","11:00"].map((time,i) => ({
    id:"OS-"+i, customerId:"C1", unit:"Sul", time, date:i<3?"2027-01-10":"2027-01-11",
    status:i===6?"Cancelada":"Agendada", appointmentConfirmation:["","","","","Reagendamento solicitado","Confirmado",""][i],
  }));
  const result = chatCustomerContext(state,phone,{},now);
  assert.equal(result.upcoming.length,3);
  assert.deepEqual(result.tomorrowVisits.map(row=>[row.id,row.changeRequested]),[["OS-3",false],["OS-4",true]]);
  assert.deepEqual(chatCustomerContext(state,phone,{unit:"Norte"},now).tomorrowVisits,[]);
});

test("171/172: histórico preserva duas remarcações e seus motivos, sem incluir notas alheias", async () => {
  const {prepareDeskAction} = await import("../lib/chatdesk-actions.ts");
  const state = fixture(), now = new Date("2027-01-10T12:00:00Z");
  state.moduleRecords["Funcionários"] = [{id:"T1",name:"Equipe fictícia"}];
  state.serviceOrders = [{id:"OS-A",customerId:"C1",tech:"Equipe fictícia",employeeId:"T1",status:"Agendada",
    date:"2027-01-14",time:"08:00",durationMinutes:60,timeline:[{id:"note:1",internalNote:"Nota não relacionada"}]}];
  const move = (source,time,reason,id) => prepareDeskAction(source,{kind:"reschedule",fields:["OS-A","2027-01-14",time,"60","T1",reason]},id,now).next;
  const first = move(state,"10:00","Acesso liberado mais tarde","00000000-0000-4000-8000-000000000171");
  const second = move(first,"11:00","Pedido da unidade","00000000-0000-4000-8000-000000000172");
  const history = chatCustomerContext(second,phone,{},now).orders[0].scheduleHistory;
  assert.equal(history.length,2);
  assert.match(history[0].description,/10:00.*11:00.*Pedido da unidade/);
  assert.match(history[1].description,/08:00.*10:00.*Acesso liberado mais tarde/);
  assert.deepEqual(chatCustomerContext({...second,serviceOrders:[]},phone,{},now).orders,[]);
});

test("165: troca de responsável homônimo mantém segundo técnico e verifica conflitos por identidade", async () => {
  const {prepareDeskAction} = await import("../lib/chatdesk-actions.ts");
  const state = fixture(), now = new Date("2027-01-10T12:00:00Z");
  state.moduleRecords["Funcionários"] = [{id:"A",name:"Alex"},{id:"B",name:"Alex"},{id:"C",name:"Dani"}];
  const original = {id:"OS-A",customerId:"C1",tech:"Alex",employeeId:"A",technicianIds:["A","C"],status:"Agendada",date:"2027-01-14",time:"10:00",durationMinutes:60};
  const other = {...original,id:"OS-B",customerId:"C2",technicianIds:["A"]};
  state.serviceOrders = [original,other];
  const move = () => prepareDeskAction(state,{kind:"reschedule",fields:["OS-A",original.date,original.time,"60","B"]},"00000000-0000-4000-8000-000000000165",now);
  assert.deepEqual(move().record.technicianIds,["B","C"]);
  other.technicianIds.push("C");
  assert.throws(move,/Conflito de agenda/);
  other.technicianIds = [];
  delete other.employeeId;
  assert.throws(move,/Conflito de agenda/);
  assert.deepEqual(original.technicianIds,["A","C"]);
});

test("150/160: alternativa recente recupera a original do cliente além das vinte propostas recentes", () => {
  const state = fixture();
  const [original, foreign, revised] = state.moduleRecords["Orçamentos"];
  original.date = "2025-01-01";
  revised.date = "2026-12-01";
  revised.alternativeToBudgetId = original.id;
  const older = Array.from({length:24}, (_,i) => ({...original,id:"OLD-"+i,date:"2026-05-01"}));
  state.moduleRecords["Orçamentos"] = [foreign,revised,...older,original];
  const recent = chatBudgetPreviews(state, phone);
  assert.deepEqual(recent.map(row => row.id), [revised.id]);
  const history = chatBudgetPreviews(state, phone, false, true);
  assert.equal(history.length,21);
  assert.equal(history.at(-1).id,original.id);
  revised.alternativeToBudgetId = foreign.id;
  assert.equal(chatBudgetPreviews(state,phone,false,true).length,20);
  assert.equal(chatBudgetPreviews(state,phone)[0].alternativeToBudgetId,undefined);
});

test("181–184: histórico preserva o vínculo explícito e descarta nome ambíguo e aparelho alheio", () => {
  const state = fixture();
  state.customers[0].name = "Clínica São José";
  state.customers.push({id:"C2", name:"CLINICA SAO JOSE", phone:"5517999990001"});
  state.moduleRecords.Equipamentos = [
    {id:"E1",customerId:"C1",name:"Split"},
    {id:"E2",customerId:"C2",name:"Cassete"}
  ];
  const visit = {id:"OS-A",customerId:"C1",client:"Clínica São José",status:"Concluída",equipmentIds:["E1"]};
  state.serviceOrders = [visit,{...visit,id:"OS-B",customerId:undefined},{...visit,id:"OS-C",equipmentIds:["E2"]}];
  const visible = (equipmentId) => chatCustomerContext(state,phone,{equipmentId}).orders.map(row => row.id);
  assert.deepEqual(visible("E1"),["OS-A"]);
  assert.deepEqual(visible("E2"),[]);
  state.customers.pop();
  assert.deepEqual(visible("E1"),["OS-A","OS-B"]);
});

test("99/180/182: checkout registrado prevalece sobre situação agendada desatualizada", async () => {
  const {prepareDeskAction, confirmedVisitMessage, queueVisitNotice} = await import("../lib/chatdesk-actions.ts");
  const now = new Date("2027-01-10T12:00:00Z");
  const state = fixture();
  const order = {id:"OS-A",customerId:"C1",date:"2027-01-10",time:"15:00",status:"Agendada",
    service:"Visita fictícia",address:"Unidade de teste",checkOutAt:now.toISOString()};
  state.serviceOrders = [order];
  const request = {phone,queueActivity:{incoming:{text:"Horário da visita OS-A",at:now.toISOString()}}};
  assert.equal(queueVisitNotice(state,request,now),undefined);
  assert.equal(confirmedVisitMessage({...order,status:"Cliente confirmado"},now),undefined);
  assert.deepEqual(chatCustomerContext(state,phone,{},now).upcoming,[]);
  order.date = "2027-01-11";
  assert.deepEqual(chatCustomerContext(state,phone,{},now).tomorrowVisits,[]);
  const prepare = (kind,fields) => prepareDeskAction(state,{kind,fields},"00000000-0000-4000-8000-000000000182",now);
  assert.throws(()=>prepare("confirmation",["OS-A"]),/ainda não iniciada/);
  assert.throws(()=>prepare("reschedule",["OS-A",order.date,"16:00","60","T1"]),/encerrada/);
  delete order.checkOutAt;
  assert.equal(chatCustomerContext(state,phone,{},now).tomorrowVisits.length,1);
});

test("165: promover o segundo técnico preserva a equipe e verifica o horário do antigo responsável", async () => {
  const {parseDeskAction,prepareDeskAction} = await import("../lib/chatdesk-actions.ts");
  const state = fixture(), now = new Date("2027-01-10T12:00:00Z");
  state.moduleRecords["Funcionários"] = [{id:"A",name:"Ana"},{id:"B",name:"Bia"}];
  const order = {id:"OS-A",customerId:"C1",employeeId:"A",techId:"A",tech:"Ana",technicianIds:["A","B"],date:"2027-01-11",time:"10:00",durationMinutes:60,status:"Agendada"};
  state.serviceOrders = [order];
  const move = () => prepareDeskAction(state,parseDeskAction("reagendar | OS-A | 2027-01-11 | 14:00 | 60 | B"),"00000000-0000-4000-8000-000000000165",now);
  const revised = move().record;
  assert.deepEqual(revised.technicianIds,["B","A"]);
  assert.equal(revised.employeeId,"B");
  assert.equal(revised.tech,"Bia");
  state.serviceOrders.push({...order,id:"OS-B",customerId:"C2",technicianIds:["A"],time:"14:30"});
  assert.throws(move,/Conflito de agenda com OS-B/);
  assert.deepEqual(order.technicianIds,["A","B"]);
});

test("7/8: a fila distingue remarcação solicitada, negada e corrigida na mesma mensagem", async () => {
  const {queueVisitNotice} = await import("../lib/chatdesk-actions.ts");
  const state = fixture(), now = new Date("2027-01-15T12:00:00Z");
  state.serviceOrders = [{id:"OS-A",customerId:"C1",date:"2027-01-15",time:"11:00",status:"Agendada"}];
  const notice = text => queueVisitNotice(state,{phone,queueActivity:{incoming:{text,at:now.toISOString()}}},now);
  for (const text of ["Não quero cancelar a visita", "Confirmo OS-A, sem reagendamento", "Não precisa remarcar o horário"]) {
    assert.equal(notice(text)?.requestedChange,false);
  }
  for (const text of ["Preciso remarcar a visita", "Não quero cancelar, mas preciso reagendar OS-A", "Não vou conseguir ir. Remarque a visita"]) {
    assert.equal(notice(text)?.requestedChange,true);
  }
  assert.equal(notice("Não quero cancelar minha assinatura"),undefined);
});

test("189/192: sintomas por aparelho e próxima preventiva da unidade", () => {
  const state = fixture(), now = new Date("2027-01-10T12:00:00Z");
  state.moduleRecords.Equipamentos = [
    {id:"E",customerId:"C1",name:"Split",unit:"Sul",nextMaintenanceDate:"2027-01-20"},
    {id:"N",customerId:"C1",name:"Cassete",unit:"Norte",nextMaintenanceDate:"2027-01-15"},
    {id:"X",customerId:"C2",unit:"Sul",nextMaintenanceDate:"2027-01-10"}
  ];
  const row = {customerId:"C1",unit:"Sul",equipmentId:"E",assistance:{reportedDefect:"Não gela"}};
  state.serviceOrders = [{...row,id:"A"},{...row,id:"B",equipmentIds:["E"],assistance:{reportedDefect:"NAO GELA"}},{...row,id:"C",equipmentIds:["E","N"]}];
  const read = filters => chatCustomerContext(state,phone,filters,now);
  assert.deepEqual(read({unit:"Sul",equipmentId:"E"}).repeatedDefects,[{description:"Não gela",orders:["A","B"]}]);
  assert.equal(read({}).nextMaintenance.name,"Cassete");
  assert.equal(read({unit:"Sul"}).nextMaintenance.date,"2027-01-20");
  assert.equal(read({unit:"Sul",equipmentId:"N"}).nextMaintenance,undefined);
  assert.deepEqual(read({equipmentId:"N"}).repeatedDefects,[]);
});

test("188: endereços observados exigem OS individual concluída do aparelho e cliente selecionados", () => {
  const state = fixture();
  state.moduleRecords.Equipamentos = [{id:"E1",customerId:"C1"}];
  const order = {customerId:"C1",equipmentId:"E1",status:"Concluída"};
  state.serviceOrders = [
    {...order,id:"A",date:"2026-12-01",address:"Rua A, 10"},
    {...order,id:"B",date:"2026-12-02",address:"RUA A 10"},
    {...order,id:"C",date:"2026-12-03",equipmentIds:["E1"],address:"Rua B"},
    {...order,id:"D",customerId:"C2",address:"Outro cliente"},
    {...order,id:"E",equipmentIds:["E1","E2"],address:"Ambíguo"},
    {...order,id:"F",equipmentId:"E2",address:"Outro aparelho"},
    {...order,id:"G",status:"Aberta",address:"Pendente"}
  ];
  const lookup = () => chatCustomerContext(state,phone,{equipmentId:"E1"});
  assert.deepEqual(lookup().addressHistory.map(row => row.orderId), ["C","B"]);
  state.moduleRecords.Equipamentos = [];
  assert.deepEqual(lookup().addressHistory, []);
});
