import {test} from "node:test";
import assert from "node:assert/strict";
import {readWebmailPalette,webmailPalette} from "../lib/webmail-palette.ts";

test("quatro caixas ganham tons distintos sem depender da ordem das mensagens ou contas",()=>{
 const accounts=["comercial","financeiro","suporte","agenda"].map(id=>({id,address:id+"@example.com"}));
 const expected=webmailPalette(accounts);
 assert.deepEqual(expected,{agenda:"roxo",comercial:"verde",financeiro:"amarelo",suporte:"laranja"});
 assert.deepEqual(webmailPalette([...accounts].reverse()),expected);
 assert.deepEqual(webmailPalette([...accounts,accounts[2]]),expected);
 assert.deepEqual(webmailPalette([]),{});
});

test("novas contas recebem cores livres sem alterar as cores existentes",()=>{
 const late={id:"a".repeat(24),address:"vendas@example.com"};
 const early={id:"b".repeat(24),address:"agenda@example.com"};
 const current=readWebmailPalette({[late.id]:"roxo",["c".repeat(24)]:"invalida"});
 assert.deepEqual(webmailPalette([early,late],current),{[late.id]:"roxo",[early.id]:"verde"});
});
