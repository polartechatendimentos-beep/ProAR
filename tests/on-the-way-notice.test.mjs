import test from "node:test";
import assert from "node:assert/strict";
import {onTheWayNotices,etaWindow,validEtaMinutes,onTheWayPhone} from "../lib/on-the-way-notice.ts";
import {applyAttendanceAction} from "../lib/mobile-attendance-actions.ts";

const now=new Date("2026-12-19T17:00:00Z"); // 14:00 em São Paulo
const customer=(extra={})=>({id:"C1",name:"Marina Souza",document:"123.456.789-09",whatsapp:"(17) 99123-4567",...extra});
const order=(extra={})=>({id:"OS-10",customerId:"C1",client:"Marina Souza",tech:"Carlos Lima",status:"Técnico a caminho",onTheWayAt:"2026-12-19T16:55:00Z",onTheWayEtaMinutes:25,...extra});
const run=(o,c=customer())=>onTheWayNotices({serviceOrders:[o],customers:[c]},"PolarTech",now);

test("saída recente gera um aviso com previsão de chegada",()=>{
 const [notice]=run(order());
 assert.equal(notice.to,"5517991234567");
 assert.equal(notice.sourceId,"on-the-way:OS-10:2026-12-19T16:55:00Z");
 assert.match(notice.text,/^Olá, Marina! Aqui é a PolarTech\./);
 assert.match(notice.text,/O técnico Carlos está a caminho para o seu atendimento \(OS OS-10\)\./);
 assert.match(notice.text,/Previsão de chegada: entre 14:10 e 14:35\./);
});

test("cliente empresa recebe saudação sem nome",()=>{
 const [notice]=run(order(),customer({name:"GREENPLAC LTDA",document:"12.345.678/0001-90"}));
 assert.match(notice.text,/^Olá! Aqui é a PolarTech\./);
});

test("sem previsão, o aviso sai sem horário",()=>{
 const [notice]=run(order({onTheWayEtaMinutes:null}));
 assert.doesNotMatch(notice.text,/Previsão/);
});

test("não avisa depois do check-in, fora da janela, sem telefone, com recusa ou se o técnico desmarcou",()=>{
 assert.equal(run(order({checkInAt:"2026-12-19T16:58:00Z"})).length,0);
 assert.equal(run(order({onTheWayAt:"2026-12-19T16:00:00Z"})).length,0);
 assert.equal(run(order(),customer({whatsapp:""})).length,0);
 assert.equal(run(order(),customer({whatsappOptOut:true})).length,0);
 assert.equal(run(order({onTheWayNotice:false})).length,0);
 assert.equal(run(order({status:"Agendada"})).length,0);
});

test("cliente é achado só pelo id, nunca pelo nome",()=>{
 assert.equal(onTheWayPhone({customerId:"",client:"Marina Souza"},[customer()]),"");
 assert.equal(onTheWayPhone({customerId:"C1"},[customer()]),"5517991234567");
});

test("janela não recria previsão vencida nem amplia a janela original",()=>{
 assert.equal(etaWindow("2026-12-19T16:30:00Z",10,now),null);
 assert.deepEqual(etaWindow("2026-12-19T16:55:00Z",6,new Date("2026-12-19T17:00:59Z")),{from:"14:05",to:"14:20"});
 const [notice] = run(order({onTheWayEtaMinutes:3}));
 assert.doesNotMatch(notice.text,/Previsão|saiu agora/);
 assert.equal(etaWindow("2026-12-19T16:30:00Z",null,now),null);
 assert.throws(()=>validEtaMinutes(500));
 assert.equal(validEtaMinutes(""),null);
});

test("app de campo registra a saída uma vez e recusa depois do check-in",()=>{
 const session={username:"carlos",displayName:"Carlos Lima",role:"tecnico"};
 const base={id:"OS-10",status:"Agendada",tech:"Carlos Lima"};
 const next=applyAttendanceAction(base,{action:"on-the-way",requestId:"r1",minutes:20},session,false,"2026-12-19T16:55:00Z");
 assert.equal(next.status,"Técnico a caminho");
 assert.equal(next.onTheWayAt,"2026-12-19T16:55:00Z");
 assert.equal(next.onTheWayEtaMinutes,20);
 assert.equal(next.onTheWayNotice,true);
 assert.throws(()=>applyAttendanceAction(next,{action:"on-the-way",requestId:"r2"},session,false,"2026-12-19T16:56:00Z"),/já foi registrada/);
 assert.throws(()=>applyAttendanceAction({...base,checkInAt:"x"},{action:"on-the-way",requestId:"r3"},session,false,"2026-12-19T16:56:00Z"),/check-in/);
 assert.equal(applyAttendanceAction(base,{action:"on-the-way",requestId:"r4",notify:false},session,false,"2026-12-19T16:55:00Z").onTheWayNotice,false);
});


test("cron não usa telefone avulso da OS se o cliente não é único ou não tem telefone",()=>{
 const o=order({customerPhone:"(17) 99123-4567"});
 for(const customers of [[],[customer({id:"outro"})],[customer({whatsapp:""})],[customer(),customer()]]){
  assert.deepEqual(onTheWayNotices({serviceOrders:[o],customers},"PolarTech",now),[]);
 }
});

test("DDD 55 local é normalizado sem ser confundido com o código do Brasil",()=>{
 assert.equal(onTheWayPhone(order(),[customer({whatsapp:"(55) 99123-4567"})]),"5555991234567");
});
