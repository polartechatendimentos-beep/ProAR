import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const page=await readFile(new URL("../app/atendimento/page.tsx",import.meta.url),"utf8");
const css=await readFile(new URL("../app/atendimento/workspace.module.css",import.meta.url),"utf8");

test("the workbench keeps supervision collapsed and the daily workflow in three panels",()=>{
 const overview=page.indexOf('<details className={styles.supervisionDisclosure}>');
 const inbox=page.indexOf('aria-label="Caixa de entrada"');
 const conversation=page.indexOf('aria-label="Conversa"');
 const customer=page.indexOf('aria-label="Resumo do cliente"');
 assert.ok(overview>=0&&overview<inbox&&inbox<conversation&&conversation<customer);
 assert.match(page,/useState\(true\);\n  const \[detailView/);
 assert.match(page,/key:"whatsapp",label:"WhatsApp"},{key:"email",label:"E-mail"/);
 assert.match(css,/\.desk\[data-pane="fila"\]>\.conversation/);
 assert.match(css,/\.desk\[data-pane="ficha"\]>\.conversation/);
});

test("customer shortcuts navigate without sending and compose modes remain separate",()=>{
 const actions=page.slice(page.indexOf('aria-label="Resumo do cliente"'),page.indexOf('aria-label="Painel de contexto"'));
 assert.match(actions,/setNote\(false\);setMobilePane\("conversa"\)/);
 assert.match(actions,/setContextTab\("OS e agenda"\)/);
 assert.match(actions,/href="\/\?tab=orcamento" target="_blank"/);
 assert.doesNotMatch(actions,/\bcommand\(|\bfetch\(/);
 const composer=page.slice(page.indexOf('data-compose-mode="message"'),page.indexOf('id="proar-chat-context"'));
 assert.match(composer,/data-compose-mode="note"/);
 assert.match(composer,/NOTA INTERNA • Não será enviada ao WhatsApp/);
 assert.match(composer,/command\(note \? "note" : "send", \{ text \}\)/);
});
