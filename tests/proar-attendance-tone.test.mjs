import test from "node:test";
import assert from "node:assert/strict";
import {attendanceTone} from "../lib/proar-attendance-tone.ts";
const now=Date.parse("2026-12-27T12:00:00Z"),origin={channel:"2",instance:"fixture",accountNumber:"5517999990001"},e={id:"in",direction:"in",text:"Orçamento",at:new Date(now-1000).toISOString(),origin};
const plan={key:"orcamento:servico",reply:"Para preparar o orçamento, qual serviço você precisa?",first:false,handoff:false};
test("warm acknowledgment only once in same verified account; default and authored content unchanged",()=>{
 assert.equal(attendanceTone(plan,"acolhedor",e,[],now).reply,"Entendi. "+plan.reply);
 const prior={id:"old",direction:"out",actor:"local-assistant",origin,status:"accepted",at:e.at,text:"Entendi. Outra pergunta"};
 assert.equal(attendanceTone(plan,"acolhedor",e,[prior],now).reply,plan.reply);
 assert.equal(attendanceTone(plan,"acolhedor",{...e,origin:undefined},[],now).reply,plan.reply);
 assert.equal(attendanceTone(plan,"direto",e,[],now),plan);
 for(const key of ["urgent","complaint","proar-ia:offer","agenda:recorded","cadastro:proposta:123","aprendizado:abc","tecnico:dialogo:1"]){
  const p={...plan,key};assert.equal(attendanceTone(p,"acolhedor",e,[],now),p);
 }
});
test("formal style preserves factual values and safety decisions",()=>{
 const p={...plan,reply:"Me diga se o valor de R$ 150,00 serve."};
 assert.equal(attendanceTone(p,"formal",e,[],now).reply,"Por favor, informe se o valor de R$ 150,00 serve.");
 const handoff={...p,handoff:true};assert.equal(attendanceTone(handoff,"formal",e,[],now),handoff);
});
