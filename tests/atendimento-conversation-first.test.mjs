
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("account details and quick filters do not occupy the conversation viewport",()=>{
 const extra=read("app/atendimento/AdditionalWhatsAppInbox.tsx"),css=read("app/atendimento/additional-whatsapp.module.css");
 assert.match(extra,/<details className=\{styles.channelCommands\}><summary(?: [^>]*)?>.*?Conta e conexão/);
 assert.match(extra,/className=\{styles.queue\}[\s\S]*<InboxQuickFilters ariaLabel="Filtros rápidos deste número"/);
 assert.match(extra,/Verificar recebimento/);
 assert.match(extra,/Configurar piloto restrito/);
 assert.match(read("app/atendimento/channel-inbox-controls.module.css"),/\.strip\[data-channel-inbox-filters\]\{[^}]*grid-template-columns:repeat\(5,minmax\(0,1fr\)\)[^}]*overflow:visible/);
 assert.match(css,/100dvh - 148px/);
});
test("conversation tools remain available without crowding the message stream",()=>{
 const extra=read("app/atendimento/AdditionalWhatsAppInbox.tsx"),main=read("app/atendimento/page.tsx"),actions=read("app/atendimento/WhatsAppMessageActions.tsx");
 assert.match(extra,/className=\{styles.nestedTools\}><WhatsAppHistory[^>]+\/><LinkedEmailHistory/);
 assert.match(extra,/className=\{styles.composeUtility\}>/);
 assert.match(main,/className=\{styles.threadTools\}><summary(?: [^>]*)?>[^<]*(?:<[^>]+>[^<]*)*?<\/summary><WhatsAppHistory/);
 assert.match(extra,/quickActions=\{\["in","out"\]\.includes\(message.direction\)\?/);
 assert.match(main,/quickActions=\{<>/);
 assert.match(actions,/if\(!\["in","out"\]\.includes\(message.direction\)\|\|!canManage\)return/);
 assert.match(actions,/data-message-menu="true"/);
 for(const label of ["Responder citando","Copiar link interno"])assert.ok(main.includes(label));
 for(const label of ["Responder citando","Copiar texto"])assert.ok(extra.includes(label));
});
