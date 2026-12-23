import test from "node:test";
import assert from "node:assert/strict";
import {customerReturnPortfolio,returnMessageSuggestion} from "../lib/customer-return-portfolio.ts";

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
 assert.deepEqual(summary.skipped,{inactive:2,noPhone:1,sharedPhone:2,openOrder:1,openQuote:0,upToDate:0});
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

test("retorno não sugere reativação com orçamento comercial ativo",()=>{
 const {rows,summary}=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2024-01-01")],
  moduleRecords:{"Orçamentos":[{id:"ORC-1",customerId:"1",createdAt:"2026-12-17",status:"Em negociação"}]}});
 assert.equal(rows.length,0);
 assert.equal(summary.skipped.openQuote,1);
});

test("checkout registrado evita sugerir retorno pela data antiga da agenda",()=>{
 const {rows}=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2024-01-01",{checkOutAt:"2026-12-17T17:00:00Z"})]});
 assert.equal(rows.length,0);
});

test("telefone que consta como secundário em cadastro inativo também é ambíguo",()=>{
 const {rows,summary}=run({customers:[customer("1"),customer("2",{contactOptOut:true,phone:"+55 17 99100-0001"})]});
 assert.equal(rows.length,0);
 assert.equal(summary.skipped.sharedPhone,1);
});

test("aprovação sem vínculo ou com OS de outro cliente não libera reativação",()=>{
 const {rows,summary}=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2024-01-01"),
  os("OS-2","2","2026-12-01",{sourceBudgetId:"ORC-1"})],
  moduleRecords:{"Orçamentos":[{id:"ORC-1",customerId:"1",status:"Aprovado"}]}});
 assert.equal(rows.length,0);
 assert.equal(summary.skipped.openQuote,1);
});

test("data da conclusão é interpretada no fuso de Brasília",()=>{
 const {rows}=run({customers:[customer("1")],serviceOrders:[os("OS-1","1","2024-01-01",{checkOutAt:"2025-12-18T01:00:00Z"})]});
 assert.equal(rows[0].refDate,"2025-12-17");
});
