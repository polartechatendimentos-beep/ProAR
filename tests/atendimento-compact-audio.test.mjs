import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("voice attachment opens a native audio player explicitly and keeps origin checks",()=>{
 const view=source("app/atendimento/WhatsAppAttachment.tsx"),route=source("app/api/whatsapp/attachment/route.ts");
 assert.match(view,/Ouvir áudio/);
 assert.match(view,/data-proar-voice-playback/);
 assert.match(view,/<audio [^>]*controls preload="metadata"/);
 assert.match(view,/event\.currentTarget\.play\(\)/);
 assert.match(view,/x-proar-company-id/);
 assert.match(view,/URL\.revokeObjectURL/);
 assert.match(route,/originMatchesChat\(chat,origin\)/);
 assert.match(route,/canReadChat\(access\.actor,chat\)/);
});
test("compact conversation keeps customer review and system actions accessible",()=>{
 const view=source("app/atendimento/AdditionalWhatsAppInbox.tsx"),badge=source("app/atendimento/InboundCustomerBadge.tsx");
 assert.match(view,/<InboundCustomerBadge compact/);
 assert.match(badge,/<details/);
 assert.match(view,/nestedTools/);
 // The action now opens the dedicated drawer, rather than expanding
 // the old inline parent details and pushing the composer away.
 assert.match(view,/setShowCustomer\(false\);setShowActions\(true\);const panel=document\.getElementById\("proar-ia-erp-"\+channel\)/);
 assert.match(view,/if\(panel\)\{panel\.open=true;\}/);
 assert.match(view,/hidden=\{!showCustomer&&!showActions\}/);
 assert.match(view,/Fechar contexto da conversa/);
 assert.match(view,/Ações no ERP/);
 assert.match(view,/Marcar(?: como)? respondida/);
});
test("customer uppercase is presentational and applied to OS and mobile",()=>{
 const css=source("app/proar-client-names.css");
 assert.match(source("app/layout.tsx"),/import "\.\/proar-client-names\.css"/);
 assert.match(css,/\.client-cell strong/);
 assert.match(css,/\[data-proar-field-client\]/);
 assert.match(css,/text-transform:uppercase/);
 assert.doesNotMatch(css,/textarea|\.messages|\binput\b/);
});

test("attachment preserves its identity across identical polls and cannot load indefinitely",()=>{
 const view=source("app/atendimento/WhatsAppAttachment.tsx"),extra=source("app/atendimento/AdditionalWhatsAppInbox.tsx");
 assert.match(view,/memo\(function StableWhatsAppAttachment/);
 assert.match(view,/previous\.companyId===next\.companyId&&previous\.phone===next\.phone&&previous\.channel===next\.channel/);
 assert.match(view,/JSON\.stringify\(previous\.message\)===JSON\.stringify\(next\.message\)/);
 assert.match(extra,/setThread\(previous=>previous&&JSON\.stringify\(previous\)===JSON\.stringify\(result\)\?previous:result\)/);
 assert.match(view,/controller\.abort\(\);playRequested\.current=false;setBusy\(false\);setError/);
 assert.match(view,/window\.clearTimeout\(timeout\)/);
 assert.match(view,/if\(!blob\.size\)throw new Error/);
});
