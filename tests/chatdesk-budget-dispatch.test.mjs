import assert from "node:assert/strict";
import {test} from "node:test";
import {applyChatDeliveryReceipt,completeChatSend} from "../lib/chatdesk-delivery.ts";
import {runBudgetDispatch} from "../lib/chatdesk-budget-dispatch.ts";

const actor = {admin:false, role:"Atendente", canWrite:true, username:"ana", displayName:"Ana", sectors:["Geral"], writeSectors:["Geral"]};
function fixture() {
  let chat = {companyId:"A", phone:"5517999990000", sector:"Geral", assignee:"", revision:1, messages:[], requests:[]};
  let archives = 0;
  let sends = 0;
  let conflicts = 0;
  async function change(transform) {
    for (;;) {
      const previous = chat;
      const next = transform(previous);
      if (!next) return {changed:false, chat};
      await Promise.resolve();
      if (previous !== chat) { conflicts++; continue; }
      chat = {...next, revision:previous.revision + 1};
      return {changed:true,chat};
    }
  }
  const options = {
    actor, change, requestId:"00000000-0000-4000-8000-000000000001",
    filename:"REV2.pdf", version:{id:"REV2",version:"2",sha256:"fixture"}, text:"Orçamento REV2 · Revisão 2",
    archive:async () => { archives++; },
    recheck:async () => true,
    send:async (caption) => { sends++; assert.match(caption,/Revisão 2/); return "PROVIDER-REV2"; },
  };
  return {options, chat:()=>chat, counts:()=>({archives,sends,conflicts})};
}
test("requisições concorrentes com a mesma chave chamam o provedor uma vez", async () => {
  const f=fixture();
  const outcomes=await Promise.all([runBudgetDispatch(f.options),runBudgetDispatch(f.options)]);
  assert.deepEqual(outcomes.sort(),["accepted","duplicate"]);
  assert.deepEqual(f.counts(),{archives:1,sends:1,conflicts:1});
  assert.equal(f.chat().messages[0].providerMessageId,"PROVIDER-REV2");
});
test("mudança de revisão e recusa superveniente interrompem o envio", async () => {
  for (const kind of ["revision","optOut"]) {
    const f=fixture();
    f.options.recheck=async () => {
      if(kind==="revision")return false;
      await f.options.change(current=>({...current,optOut:true}));
      return true;
    };
    assert.equal(await runBudgetDispatch(f.options),"blocked");
    assert.equal(f.counts().sends,0);
    assert.equal(f.chat().messages[0].status,"blocked-context");
    if (kind === "revision") assert.equal(await runBudgetDispatch(f.options),"blocked");
    assert.equal(f.counts().sends,0);
  }
});
test("falha de arquivo interrompe despacho e falha do provedor não gera reenvio", async () => {
  const storage=fixture();
  storage.options.archive=async()=>{throw Error("fixture");};
  assert.equal(await runBudgetDispatch(storage.options),"archive-failed");
  assert.equal(await runBudgetDispatch(storage.options),"archive-failed");
  assert.equal(storage.counts().sends,0);
  const provider=fixture();
  let attempts=0;
  provider.options.send=async()=>{attempts++;throw Error("fixture");};
  assert.equal(await runBudgetDispatch(provider.options),"unknown");
  assert.equal(await runBudgetDispatch(provider.options),"unknown");
  assert.equal(attempts,1);
});

test("perfil sem escrita não reserva nem transmite o documento", async () => {
  const f=fixture();
  const readOnly={...f.options.actor,writeSectors:[],canWrite:false};
  await assert.rejects(runBudgetDispatch({...f.options,actor:readOnly}),/Acesso negado/);
  assert.equal(f.chat().messages.length,0);
  assert.deepEqual(f.counts(),{archives:0,sends:0,conflicts:0});
});

test("repetição confirma a revisão aceita e rejeita outra proposta na mesma chave", async () => {
  const f=fixture();
  assert.equal(await runBudgetDispatch(f.options),"accepted");
  assert.equal(await runBudgetDispatch(f.options),"accepted");
  for(const version of [{...f.options.version,version:"3"},{...f.options.version,id:"OUTRA"}]) {
    assert.equal(await runBudgetDispatch({...f.options,version}),"conflict");
  }
  assert.equal(f.counts().sends,1);
  assert.equal(f.counts().archives,1);
});
test("recibo de falha anterior à resposta do provedor aparece já na confirmação inicial", async () => {
  const f=fixture();
  const dispatch=f.options.send;
  f.options.send=async caption=>{
    const id=await dispatch(caption);
    await f.options.change(chat=>applyChatDeliveryReceipt(chat,{providerMessageId:id,deliveryStatus:"failed"}));
    return id;
  };
  assert.equal(await runBudgetDispatch(f.options),"failed");
  assert.equal(await runBudgetDispatch(f.options),"failed");
  assert.equal(f.counts().sends,1);
});

test("uma conclusão atrasada conserva o ID confirmado para recibos posteriores", async () => {
  const f=fixture();
  assert.equal(await runBudgetDispatch(f.options),"accepted");
  for(const [status,id] of [["unknown",undefined],["blocked-context",undefined],["accepted","OUTRO-ID"]]) {
    const stale=await f.options.change(chat=>completeChatSend(chat,f.options.requestId,status,id));
    assert.equal(stale.changed,false);
  }
  await f.options.change(chat=>applyChatDeliveryReceipt(chat,{providerMessageId:"PROVIDER-REV2",deliveryStatus:"read"}));
  assert.equal(f.chat().messages.length,1);
  assert.equal(f.chat().messages[0].deliveryStatus,"read");
  assert.equal(await runBudgetDispatch(f.options),"accepted");
  assert.equal(f.counts().sends,1);
});
