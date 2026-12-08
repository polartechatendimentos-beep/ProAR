import assert from "node:assert/strict";
import {test} from "node:test";
import {threadWindow, restoredThreadScroll} from "../lib/chatdesk-thread-window.ts";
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
