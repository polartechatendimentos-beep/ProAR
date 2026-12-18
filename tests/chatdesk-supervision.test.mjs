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
