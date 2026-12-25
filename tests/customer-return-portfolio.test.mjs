import test from "node:test";
import assert from "node:assert/strict";
import {customerReturnPortfolio,returnMessageSuggestion,filterReturnPortfolio,sameReturnRow} from "../lib/customer-return-portfolio.ts";

const today="2026-12-18";
const customer=(id,extra={})=>({id,name:"Cliente "+id,whatsapp:"(17) 99100-00"+id.padStart(2,"0"),createdAt:"2025-01-10",...extra});
const os=(id,customerId,date,extra={})=>({id,customerId,date,status:"Concluída",service:"Higienização",...extra});
const run=(state,opts={})=>customerReturnPortfolio({customers:[],serviceOrders:[],moduleRecords:{},...state},{today,...opts});

test("cliente sem serviço há mais de um ano entra como reativação",()=>{
 const {rows,summary}=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2025-10-01")]});
 assert.equal(rows.length,1);
 assert.equal(rows[0].kind,"reativacao");
 assert.equal(rows[0].phone,"5517991000001");
 assert.equal(summary.byKind.reativacao,1);
 assert.equal(run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2025-10-01")]},{inactiveDays:730}).rows[0].kind,"manutencao");
});

test("manutenção preventiva aparece perto do intervalo e some quando o serviço é recente",()=>{
 const due=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2026-06-20")]});
 assert.equal(due.rows[0].kind,"manutencao");
 assert.equal(due.rows[0].due,"2026-12-17");
 const recent=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2026-11-01")]});
 assert.equal(recent.rows.length,0);
 assert.equal(recent.summary.skipped.upToDate,1);
});

test("PMOC com data nos próximos 30 dias tem prioridade sobre manutenção",()=>{
 const order=os("OS-9","1","2026-09-01",{pmoc:{reviewDate:"2027-01-05"}});
 const {rows}=run({customers:[customer("1")],serviceOrders:[order]});
 assert.equal(rows[0].kind,"pmoc");
 assert.equal(rows[0].overdue,false);
 const done=run({customers:[customer("1")],serviceOrders:[os("OS-8","1","2026-06-01",{pmoc:{reviewDate:"2026-12-01"}}),os("OS-10","1","2026-12-02")]});
 assert.notEqual(done.rows[0]?.kind,"pmoc");
});

test("orçamento enviado sem resposta vem primeiro, com valor",()=>{
 const quote={id:"ORC-1",customerId:"2",status:"Enviado",value:1890.5,createdAt:"2026-12-01T10:00:00Z",endDate:"2026-12-30"};
 const {rows,summary}=run({customers:[customer("1"),customer("2")],serviceOrders:[os("OS-1","1","2025-01-01")],moduleRecords:{"Orçamentos":[quote]}});
 assert.deepEqual(rows.map(r=>r.kind),["orcamento","reativacao"]);
 assert.equal(rows[0].valueCents,189050);
 assert.equal(summary.quotedCents,189050);
 const fresh=run({customers:[customer("2")],moduleRecords:{"Orçamentos":[{...quote,createdAt:"2026-12-16"}]}});
 assert.equal(fresh.rows.length,0);
 const converted=run({customers:[customer("2")],serviceOrders:[os("OS-5","2","2026-12-10",{sourceBudgetId:"ORC-1"})],moduleRecords:{"Orçamentos":[quote]}});
 assert.notEqual(converted.rows[0]?.kind,"orcamento");
});

test("fica de fora: inativo, sem telefone, telefone repetido e OS em aberto",()=>{
 const {rows,summary}=run({customers:[
  customer("1",{status:"Inativo"}),customer("2",{whatsapp:"",phone:""}),
  customer("3",{whatsapp:"17991009999"}),customer("4",{whatsapp:"17991009999"}),
  customer("5"),customer("6",{doNotContact:true}),
 ],serviceOrders:[os("OS-1","5","2024-01-01"),os("OS-2","5","2026-12-15",{status:"Agendada"})]});
 assert.equal(rows.length,0);
 assert.deepEqual(summary.skipped,{inactive:2,noPhone:1,sharedPhone:2,conflictingId:0,openOrder:1,reviewBlocked:0,upToDate:0});
});

test("cadastro antigo sem nenhum serviço vira primeira compra",()=>{
 const {rows}=run({customers:[customer("1"),customer("2",{createdAt:"2026-12-10"})]});
 assert.deepEqual(rows.map(r=>[r.customerId,r.kind]),[["1","primeira_compra"]]);
});

test("sugestão de mensagem é só um texto para a equipe revisar",()=>{
 const text=returnMessageSuggestion({kind:"pmoc",customerName:"Maria Souza",due:"2027-01-05",refId:"OS-9"},"PolarTech");
 assert.match(text,/^Olá, Maria! Aqui é da PolarTech\./);
 assert.match(text,/05\/01\/2027/);
});

test("data inválida é recusada",()=>{
 assert.throws(()=>customerReturnPortfolio({customers:[],serviceOrders:[],moduleRecords:{}},{today:"18/12/2026"}));
});

test("não sugere retorno a orçamento convertido em venda ou primeira compra já registrada",()=>{
 const quote={id:"ORC-1",customerId:"1",status:"Enviado",value:100,createdAt:"2026-12-01"};
 const result=run({customers:[customer("1"),customer("2")],moduleRecords:{"Orçamentos":[quote],Vendas:[{id:"VEN-1",sourceBudgetId:"ORC-1"},{id:"VEN-2",customerId:"2"}]}});
 assert.equal(result.rows.length,0);
});
test("orçamento mais novo em negociação não aciona retorno ao antigo e aprovação pendente evita nova abordagem",()=>{
 const q={id:"ORC-1",customerId:"1",status:"Enviado",createdAt:"2026-12-01"};
 const state={customers:[customer("1")],moduleRecords:{"Orçamentos":[q,{...q,id:"ORC-2",createdAt:"2026-12-17"}]}};
 assert.equal(run(state).rows.length,0);
 const approval=run({customers:[customer("1")],moduleRecords:{"Orçamentos":[q,{...q,id:"ORC-2",status:"Aprovado"}]}});
 assert.equal(approval.rows.length,0);assert.equal(approval.summary.skipped.reviewBlocked,1);
 const dupe=run({customers:[customer("1")],moduleRecords:{"Orçamentos":[q,q]}});
 assert.equal(dupe.rows.length,0);assert.equal(dupe.summary.skipped.reviewBlocked,1);
});
test("telefone secundário e inativo também tornam identidade ambígua; ID repetido não é escolhido arbitrariamente",()=>{
 const shared=customer("1",{whatsapp:"17991009999"});
 const r=run({customers:[shared,customer("2",{status:"Inativo",phone:"17991009999"}),customer("3"),customer("3",{whatsapp:"17991008888"})]});
 assert.equal(r.rows.length,0);assert.equal(r.summary.skipped.sharedPhone,1);assert.equal(r.summary.skipped.conflictingId,1);
});
test("filtros server-side e revisão exata não permitem preparar conversa de linha alterada",()=>{
 const q={id:"ORC-1",customerId:"1",status:"Enviado",value:100,createdAt:"2026-12-01",endDate:"2026-12-10"};
 const state={customers:[customer("1",{name:"João Cliente"}),customer("2")],moduleRecords:{"Orçamentos":[q]}};
 const {rows}=run(state);
 assert.equal(filterReturnPortfolio(rows,"","joao","overdue").length,1);
 assert.equal(filterReturnPortfolio(rows,"","ORC-1","upcoming").length,0);
 assert.equal(filterReturnPortfolio(rows,"primeira_compra","Cliente 2","all").length,1);
 const selected=rows[0];assert.equal(sameReturnRow(selected,{...selected}),true);
 for(const changed of [{phone:"5517990000000"},{refId:"ORC-2"},{valueCents:200},{financialAlert:true},{reason:"Atualizado"}])assert.equal(sameReturnRow(selected,{...selected,...changed}),false);
 assert.match(returnMessageSuggestion(selected,"PolarTech"),/atualizar a proposta/);
});

test("datas brasileiras de cadastro e orçamento são reconhecidas sem aceitar calendário impossível",()=>{
 const q={id:"ORC-BR",customerId:"1",status:"Enviado",createdAt:"01/12/2026, 10:20:30"};
 const result=run({customers:[customer("1"),customer("2",{createdAt:"10/01/2025, 08:00:00"}),customer("3",{createdAt:"30/02/2025"})],moduleRecords:{"Orçamentos":[q]}});
 assert.deepEqual(result.rows.map(row=>row.customerId),["1","2"]);
 assert.equal(result.rows[0].refDate,"2026-12-01");
});
