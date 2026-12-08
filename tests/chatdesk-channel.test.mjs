import {test} from "node:test";
import assert from "node:assert/strict";
import {lastChannelEvent, whatsappChannelNotice} from "../lib/chatdesk-channel.ts";

test("registro de evento permanece vinculado à empresa", () => {
  const at = "2026-12-08T09:30:00.000Z";
  assert.equal(lastChannelEvent([{payload:{companyId:"A",at}}],"A"),at);
  assert.equal(lastChannelEvent([{payload:{companyId:"A",at}}],"B"),undefined);
  assert.equal(lastChannelEvent([{payload:{companyId:"A",at:"inválido"}}],"A"),undefined);
});

test("distingue perda de conexão de falha de consulta", () => {
  assert.match(whatsappChannelNotice("open","close",false),/perdeu a conexão/);
  assert.match(whatsappChannelNotice("open",undefined,true),/confirmar/);
  assert.equal(whatsappChannelNotice("close","open",false),undefined);
  assert.equal(whatsappChannelNotice(undefined,"connecting",false),undefined);
});
