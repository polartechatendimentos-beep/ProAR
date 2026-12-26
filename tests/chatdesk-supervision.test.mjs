import assert from "node:assert/strict";
import test from "node:test";
import { supervisionIndicators } from "../lib/chatdesk-supervision.ts";
const now = Date.parse("2026-12-18T12:00:00Z");
function chat(i,minutes) {
  return {phone:String(i),messages:[],stage:"Em atendimento",queueActivity:{unansweredSince:new Date(now-minutes*60000).toISOString(),transferDates:[]}};
}
test("dez por cento da fila aberta usa os maiores tempos, arredonda o grupo e preserva a origem",()=>{
  const items = Array.from({length:11},(_,i)=>chat(i,i*5));
  items.push({...chat(15,240),stage:"Concluído"}, {...chat(16,400),optOut:true});
  const result=supervisionIndicators(items,now);
  assert.equal(result.waitingCount,11);
  assert.deepEqual(result.longest.map(entry=>entry.chat.phone),["10","9"]);
  assert.equal(result.meanMinutes,48);
  assert.equal(supervisionIndicators([],now).meanMinutes,null);
});
test("conta cada conversa transferida uma vez e reconhece histórico anterior à projeção",()=>{
  const first=chat(1,0);
  first.queueActivity.transferDates=["2026-12-12","2026-12-13"];
  const legacy={phone:"2",messages:[{direction:"event",transfer:{from:"Geral",to:"PMOC"}}]};
  assert.deepEqual(supervisionIndicators([first,legacy,chat(3,10)],now).transferred.map(c=>c.phone),["1","2"]);
});

test("fechamento reúne decisões por conversa e respeita a virada em São Paulo", () => {
  const current = chat(1, 5);
  current.queueActivity.complaintUpdateDate = "2026-12-18";
  current.queueActivity.arrivedParts = 1;
  current.followUpTask = {status:"Pendente",dueAt:"2026-12-19T02:59:59Z"};
  const tomorrow = {...chat(2, 5), assignee:"Ana", followUpTask:{status:"Pendente",dueAt:"2026-12-19T03:00:00Z"}};
  const done = {...current,stage:"Concluído"};
  const resolved = {...chat(3, 1),assignee:"Ana",followUpTask:{...current.followUpTask,status:"Concluída"}};
  const rows = supervisionIndicators([current,tomorrow,done,resolved],now).decisions;
  assert.equal(rows.length,1);
  assert.equal(rows[0].chat,current);
  assert.equal(new Set(rows[0].reasons).size,4);
  assert.deepEqual(supervisionIndicators([tomorrow],Date.parse(tomorrow.followUpTask.dueAt)).decisions[0].reasons,["Revisar tarefa de retorno"]);
  assert.deepEqual(supervisionIndicators([],now).decisions,[]);
});

test("amostra de qualidade é limitada, estável ao reordenar a fila e exclui respostas anteriores à pergunta", () => {
  const rows = Array.from({length:12}, (_, i) => {
    const record = chat(i, 5);
    record.queueActivity.incoming = {direction:"in",at:"2026-12-18T10:00:00Z"};
    record.queueActivity.humanReplyAt = "2026-12-18T11:00:00Z";
    return record;
  });
  const sample = items => supervisionIndicators(items,now).reviewSample.map(row => row.phone);
  const stale = {...rows[0],phone:"old",queueActivity:{...rows[0].queueActivity,humanReplyAt:"2026-12-17T10:00:00Z"}};
  assert.deepEqual(sample([stale,chat(15,6)]),[]);
  assert.equal(new Set(sample(rows)).size,5);
  assert.deepEqual(sample(rows),sample([...rows].reverse()));
  assert.deepEqual(sample([rows[2]]),["2"]);
});

import {chatTraffic, trafficIndicators, trafficRows, trafficContributors} from "../lib/chatdesk-traffic.ts";
import {applyChatCommand,chatQueueSummary} from "../lib/chatdesk-local.ts";
test("fila projeta picos no dia local e espera pela primeira resposta humana da sequência", () => {
  const msg = (direction,at,extra={}) => ({direction,at,text:"simulado",...extra});
  const messages = [msg("out","2026-12-19T02:14:00Z",{status:"observed"}),msg("in","2026-12-19T02:00:00Z"),
    msg("out","2026-12-19T02:02:00Z",{actor:"local-assistant"}),msg("in","2026-12-19T02:08:00Z"),
    msg("out","2026-12-19T02:10:00Z",{deliveryStatus:"failed"}),msg("in","2026-12-19T03:05:00Z")];
  const summary = chatQueueSummary({...chat(1,5),messages}).queueActivity.traffic;
  assert.deepEqual(summary,chatTraffic(messages));
  const result = trafficIndicators([summary,chatTraffic([msg("in","2026-12-18T22:00:00Z"), msg("in","2026-12-18T22:15:00Z")])]);
  assert.equal(result.meanMinutes,14);
  assert.equal(result.answered,1);
  assert.deepEqual(result.peaks[4],{count:2,hours:[19,23]});
  assert.deepEqual(result.peaks[5],{count:1,hours:[0]});
  assert.equal(trafficIndicators([]).meanMinutes,null);
});

test("detalhe de cada faixa recompõe o pico sem misturar conversas de outra faixa ou resumidas sem contagem", () => {
  const record = (phone, hours, answered) => ({phone, messages:[],queueActivity:{traffic:{hours,answered,waitMs:answered*60000}}});
  const rows = trafficRows([record("A",{10:2,11:1},1),record("B",{10:1},0),record("C",{11:2},2),chat(4,5)]);
  const detail = slot => trafficContributors(rows,slot).map(row => [row.chat.phone,row.count]);
  assert.deepEqual(detail(10),[["A",2],["B",1]]);
  assert.deepEqual(detail(11),[["C",2],["A",1]]);
  assert.deepEqual(detail("wait"),[["C",2],["A",1]]);
  assert.deepEqual(detail(12),[]);
  assert.equal(trafficIndicators(rows.map(row => row.summary)).answered,3);
});

test("reabertura por assunto usa o serviço do encerramento e aceita retomada pelo atendente", () => {
  const actor={username:"ana",displayName:"Ana",sectors:["Geral"],writeSectors:["Geral"]};
  const initial={...chat(1,1),sector:"Geral",companyId:"teste",requests:[],revision:0,intake:{service:"Instalação"}};
  const change=(state,n,action,stage) => applyChatCommand(state,actor,{action,stage,requestId:"00000000-0000-4000-8000-"+String(n).padStart(12,"0")},new Date(now+n*1000).toISOString()).chat;
  let state=change(initial,1,"stage","Concluído");
  state=change(state,2,"stage","Concluído");
  state=change({...state,intake:{service:"Manutenção"}},3,"claim");
  state=change(state,4,"stage","Concluído");
  const queue=chatQueueSummary(state);
  assert.deepEqual(queue.queueActivity.resolutionSubjects,[
    {subject:"Instalação",closed:1,reopened:1},{subject:"Manutenção",closed:1,reopened:0}]);
  const groups=supervisionIndicators([queue],now).reopenings;
  assert.deepEqual(groups.map(g=>[g.subject,g.chats[0].phone]),[["Instalação","1"],["Manutenção","1"]]);
  assert.deepEqual(supervisionIndicators([initial],now).reopenings,[]);
});

test("resposta externa pelo WhatsApp Web encerra a espera na conversa e na fila resumida", async () => {
  const {chatQueuePriority, chatQueueSummary} = await import("../lib/chatdesk-local.ts");
  const inbound = {direction:"in", text:"Aguardando retorno", id:"in", at:"2026-12-18T11:00:00Z"};
  const external = {direction:"out", text:"Respondido", actor:"WhatsApp Web", status:"observed", providerMessageId:"p1", id:"p1", at:"2026-12-18T11:02:00Z"};
  const record = {phone:"fixture",stage:"Em atendimento",messages:[inbound,external],requests:[]};
  for (const view of [record, chatQueueSummary(record)]) {
    assert.equal(chatQueuePriority(view,now).waiting,false);
  }
  external.deliveryStatus = "failed";
  assert.equal(chatQueuePriority(record,now).waiting,true);
  delete external.deliveryStatus;
  record.messages.push({...inbound,id:"in2",at:"2026-12-18T11:03:00Z"});
  assert.equal(chatQueuePriority(chatQueueSummary(record),now).waiting,true);
});
