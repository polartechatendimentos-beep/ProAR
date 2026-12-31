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
 assert.match(page,/const \[assistantOpen, setAssistantOpen\] = useState\(false\)/);
 assert.match(page,/aria-expanded=\{assistantOpen\} aria-controls="proar-chat-context" aria-label="Ficha do cliente" onClick=\{\(\)=>\{if\(window.matchMedia\("\(max-width:700px\)"\)\.matches\)\{setAssistantOpen\(true\);setMobilePane\("ficha"\);\}else setAssistantOpen\(value=>!value\);\}\}/);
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

test("one lateral navigation keeps CRM and admin tools without a duplicated top bar",()=>{
 assert.equal(page.match(/aria-label="Áreas da central"/g)?.length,1);
 assert.doesNotMatch(page,/aria-label="Atalhos da central"/);
 assert.match(page,/mainTabs = \["Atendimentos", "Outros WhatsApps", "CRM", "Ações no sistema"\]/);
 assert.match(page,/adminTabs = \["Prospecção IA", "Automações", "Lembretes", "Assistente local", "Conexão"\]/);
 assert.match(page,/queue.actor.admin&&<details className=\{styles.inboxRailMenu\}/);
 assert.match(page,/aria-label="Menu lateral"/);
 assert.doesNotMatch(page,/className=\{styles.areaBar\}/);
 assert.match(css,/margin-inline-start:var\(--inbox-rail-width\)/);
});

test("the simplified inbox exposes quick triage before advanced filters and stays scoped to WhatsApp",()=>{
 const quick=page.indexOf('ariaLabel="Filtros rápidos da caixa de entrada"');
 const advanced=page.indexOf("<details className={styles.whatsAppFilters}>");
 const cards=page.indexOf("unifiedRows.map(entry");
 assert.ok(quick>0&&advanced>quick&&cards>advanced);
 assert.match(page,/inboxChannel!=="email"&&<>[\s\S]*<InboxQuickFilters className=\{styles.quickQueuePills\}/);
 assert.match(page,/onSelect=\{chooseQuickQueue\}/);
 for (const mode of ["all","mine","waiting","unread","pinned"]) assert.ok(page.includes('key:"'+mode+'"'));
 const choose=page.slice(page.indexOf("function chooseQuickQueue"),page.indexOf("const unifiedRows"));
 assert.match(choose,/clearAdvancedQueueFilters\(\);setMine\(mode==="mine"\);setWaitingOnly\(mode==="waiting"\)/);
 assert.match(choose,/if\(mode!=="all"\)setInboxChannel\("whatsapp"\)/);
 assert.doesNotMatch(choose,/fetch\(|command\(/);
});

test("phone focus hides only secondary chrome and retains switches to the inbox and customer",()=>{
 assert.match(page,/data-phone-view=\{queue&&tab==="Atendimentos"&&!webmailOpen&&!showPreferred&&!preferredUnavailable\?mobilePane:undefined\}/);
 assert.match(page,/aria-label="Visão do atendimento"[\s\S]*setMobilePane\("fila"\)[\s\S]*setMobilePane\("ficha"\)/);
 assert.match(css,/\.workspace\[data-phone-view=conversa\] \.clearWorkspace \.supervisionDisclosure/);
 assert.doesNotMatch(css,/\.workspace\[data-phone-view=(conversa|ficha)\][^\n]+\.mobileNav/);
});

test("the unified list preserves readable channel, latest message and visual time for each contact",()=>{
 assert.match(page,/inboxAvatar\} data-channel="email"/);
 assert.match(page,/inboxAvatar\} data-channel="whatsapp"/);
 assert.match(page,/inboxCardHeader[\s\S]*inboxStamp\(item\.date\)/);
 assert.match(page,/inboxCardHeader[\s\S]*inboxStamp\(item\.updatedAt\)/);
 assert.match(page,/priority\.deliveryIssue/);
 assert.match(css,/\.inboxCardHeader strong \{[^}]*text-overflow:ellipsis/);
});

test("preferred WhatsApp uses separate panel without inheriting primary thread focus",()=>{assert.match(page,/!showPreferred&&!preferredUnavailable/);});
