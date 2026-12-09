
import assert from "node:assert/strict";
import {test} from "node:test";
import {changeAutomation,emptyAutomation,queueEvents,operationalEvents,processQueue,recordEvent,newRecords,parseRule} from "../lib/automation-360.ts";
const at="2026-12-08T17:00:00.000Z";
const actor="admin.demo";
const rule=(rest={})=>({id:"flow",name:"Rotina",title:"Conferir execução",detail:"",trigger:"manual",action:"task",enabled:false,match:"all",conditions:[],...rest});
const change=(s,b)=>changeAutomation(s,b,actor,at);
const apply=(r)=>{const a=change(emptyAutomation("test-a"),{operation:"save",rule:{...r,enabled:false}});return change(a,{operation:"save",rule:r});};
test("primeiro salvamento é pausado; testes são isolados de tarefas e ações externas",()=>{
 assert.throws(()=>change(emptyAutomation("one"),{operation:"save",rule:rule({enabled:true})}));
 const initial=apply(rule({trigger:"os.concluida",action:"approval",conditions:[{field:"cidade",equals:"Bálsamo"}]}));
 const tested=change(initial,{operation:"test",id:"flow",facts:{cidade:"BALSAMO"},token:"test-a"});
 assert.equal(tested.runs[0].status,"simulated");
 assert.strictEqual(change(tested,{operation:"test",id:"flow",token:"test-a"}),tested);
 assert.throws(()=>change(tested,{operation:"decide",id:tested.runs[0].id,decision:"approve"}));
 assert.throws(()=>change(tested,{operation:"run",id:"flow",token:"run-a"}));
});
test("mais de uma condição, com todas ou qualquer; não aceita ação sensível",()=>{
 const conditions=[{field:"cidade",equals:"Bálsamo"},{field:"uf",equals:"SP"}];
 for(const [match,status] of [["all","ignored"],["any","simulated"]]){
   const state=apply(rule({match,conditions}));
   assert.equal(change(state,{operation:"test",id:"flow",facts:{cidade:"BALSAMO",uf:"MG"},token:"a"}).runs[0].status,status);
 }
 assert.throws(()=>parseRule(rule({action:"send_email"})));
 assert.throws(()=>parseRule(rule({trigger:"constructor"})));
});
test("mesmo evento e repetição do lote não duplicam tarefa, e decisões são auditáveis",()=>{
 const state=apply(rule({trigger:"os.concluida",action:"approval",enabled:true}));
 const e=recordEvent("os.concluida",{id:"os-1",status:"Concluída",city:"Mirassol",client:"nao-copiar"},actor,at);
 assert.deepEqual(e.facts,{status:"Concluída",cidade:"Mirassol"});
 const queued=queueEvents(state,[e,e]); assert.equal(queued.queue.length,1);
 const processed=processQueue(queued,at); assert.equal(processed.runs[0].status,"review");
 assert.strictEqual(queueEvents(processed,[e]),processed);
 assert.strictEqual(processQueue(processed,at),processed);
 const id=processed.runs[0].id;
 const approved=change(processed,{operation:"decide",id,decision:"approve"});
 assert.equal(approved.runs[0].status,"pending");
 assert.equal(change(approved,{operation:"decide",id,decision:"complete"}).runs[0].audit.length,3);
 assert.throws(()=>change(approved,{operation:"decide",id,decision:"approve"}));
});
test("pausa bloqueia o evento pendente e outra empresa não herda regras",()=>{
 const e=recordEvent("obra.criada",{id:21},actor,at);
 const state=apply(rule({trigger:"obra.criada",enabled:true}));
 const empty=emptyAutomation("test-b");
 assert.strictEqual(queueEvents(empty,[e]),empty);
 const queued=queueEvents(state,[e]);
 const paused=change(queued,{operation:"save",rule:{...state.rules[0],enabled:false}});
 assert.equal(processQueue(paused,at).runs.length,0);
});
test("gatilhos ERP identificam transições e não varrem registros anteriores",()=>{
 const before={serviceOrders:[{id:1,status:"Aberta"},{id:9,status:"Concluída"}],moduleRecords:{Vendas:[{id:"sale",status:"Pendente"}]}};
 const after={serviceOrders:[{id:1,status:"Concluída"},{id:2,status:"Agendada"},{id:9,status:"Concluída"}],moduleRecords:{
 "Acompanhamento de licitações":[{id:"l1"}],"Orçamentos":[{id:"b1",status:"Aprovado"}],PMOC:[{id:"p1"}],Vendas:[{id:"sale",status:"Confirmada"}],Compras:[{id:"c1",status:"Recebida"}]}};
 assert.deepEqual(operationalEvents(before,after,actor,at).map(e=>[e.trigger,e.source]),[
 ["licitacao.criada","l1"],["pmoc.criado","p1"],["os.criada","2"],["orcamento.aprovado","b1"],["os.agendada","2"],["os.concluida","1"],["venda.confirmada","sale"],["compra.recebida","c1"]]);
 assert.deepEqual(operationalEvents(after,after,actor,at),[]);
 assert.deepEqual(operationalEvents(undefined,after,actor,at),[]);
 assert.deepEqual(newRecords([{id:"a"}],[{id:"a"},{id:"b"},{}]),[{id:"b"}]);
});
test("registro do checklist distingue itens com o mesmo id em editais diferentes",()=>{
 assert.notEqual(recordEvent("checklist.criado",{id:1},actor,at,"edital-a").id,recordEvent("checklist.criado",{id:1},actor,at,"edital-b").id);
});
