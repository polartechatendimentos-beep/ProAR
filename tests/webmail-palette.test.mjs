import {test} from "node:test";
import assert from "node:assert/strict";
import {webmailPalette} from "../lib/webmail-palette.ts";

test("quatro caixas ganham tons distintos sem depender da ordem das mensagens ou contas",()=>{
 const accounts=["comercial","financeiro","suporte","agenda"].map(id=>({id,address:id+"@example.com"}));
 const expected=webmailPalette(accounts);
 assert.deepEqual(expected,{agenda:"turquesa",comercial:"petroleo",financeiro:"oceano",suporte:"indigo"});
 assert.deepEqual(webmailPalette([...accounts].reverse()),expected);
 assert.deepEqual(webmailPalette([...accounts,accounts[2]]),expected);
 assert.deepEqual(webmailPalette([]),{});
});
