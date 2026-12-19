import assert from "node:assert/strict";
import {test} from "node:test";
import {conversationWindow, threadWindow, restoredThreadScroll} from "../lib/chatdesk-thread-window.ts";
test("a janela inicial mostra mensagens recentes e a expansão inclui as anteriores uma vez", () => {
  const messages = Array.from({length:120},(_,i)=>i);
  assert.deepEqual(threadWindow(messages,50,false),{hidden:70,items:messages.slice(70)});
  assert.deepEqual(threadWindow(messages,100,false),{hidden:20,items:messages.slice(20)});
  assert.deepEqual(threadWindow(messages,150,false),{hidden:0,items:messages});
});
test("buscas e links internos mantêm as mensagens antigas acessíveis", () => {
  const messages = Array.from({length:100},(_,i)=>i);
  assert.deepEqual(threadWindow(messages,50,true),{hidden:0,items:messages});
  assert.deepEqual(threadWindow([],50,false),{hidden:0,items:[]});
});
test("restaura a posição pela mudança no topo da mensagem visível", () => {
  assert.equal(restoredThreadScroll(6,80,580),506);
  assert.equal(restoredThreadScroll(0,80,20),0);
});

test("a seleção usa direção e ID entre textos iguais e preserva o contexto da mensagem antiga", () => {
  const messages = Array.from({length:200}, (_,i) => ({direction:"in",id:String(i),text:"Confirmado"}));
  messages[70] = {direction:"out",id:"15",text:"Confirmado"};
  const older = conversationWindow(messages,50,"out-15");
  assert.equal(older.hidden,69);
  assert.deepEqual(older.items.slice(0,3),messages.slice(69,72));
  assert.equal(conversationWindow(messages,50,"in-15").hidden,14);
  assert.equal(conversationWindow(messages,50,"in-195").hidden,150);
  assert.equal(conversationWindow(messages,50,"out-ausente").hidden,150);
});
