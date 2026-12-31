import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const page=readFileSync("app/atendimento/page.tsx","utf8");
const css=readFileSync("app/atendimento/workspace.module.css","utf8");
const secondary=readFileSync("app/atendimento/AdditionalWhatsAppInbox.tsx","utf8");
const controls=readFileSync("app/atendimento/channel-inbox-controls.module.css","utf8");
test("shared filters are outside the 50-item scroll region on both physical channels",()=>{
 assert.ok(page.indexOf("<InboxQuickFilters className={styles.quickQueuePills}")<page.indexOf("<div ref={queuePanel} className={styles.queueList}>"));
 assert.match(secondary,/orderLabel="Ordenar conversas deste número"\/><\/div><div className=\{styles.queueList\}>/);
 assert.match(controls,/min-height:54px!important/);
});
test("focus hides the rail, message scrolling is local, and date filter emits canonical pt-BR input",()=>{
 assert.match(css,/\[data-workspace-focused=true\]>\.inboxRail\{display:none!important\}/);
 assert.match(page,/scrollToMessageInHistory/);
 assert.doesNotMatch(page,/\.scrollIntoView\(/);
 assert.match(page,/<BrazilianScheduleInput kind="date" value=\{historyDate\} onValueChange=\{setHistoryDate\}/);
});
