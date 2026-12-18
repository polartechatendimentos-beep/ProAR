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
