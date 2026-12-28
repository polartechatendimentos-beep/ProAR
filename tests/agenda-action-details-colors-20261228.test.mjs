import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const view=file("components/OperationalAgenda.tsx");
const css=file("components/OperationalAgenda.module.css");
test("ações da agenda mantêm os destinos e recebem cores funcionais distintas",()=>{
 const actions={start:"#5eead4",route:"#fbbf24",whatsapp:"#4ade80",filter:"#c4b5fd",today:"#60a5fa",book:"#67e8f9"};
 assert.match(view,/data-agenda-action="start" href=\{agendaFieldUrl\(order.id\)\}/);
 assert.match(view,/data-agenda-action="route" href=\{route\}/);
 assert.match(view,/data-agenda-action="whatsapp" href=\{whatsapp\}/);
 for(const [action,color] of Object.entries(actions)){
  assert.ok(view.includes('data-agenda-action="'+action+'"'));
  assert.ok(css.includes('[data-agenda-action="'+action+'"]{--agenda-action-accent:'+color));
 }
 assert.equal(new Set(Object.values(actions)).size,6);
 assert.match(css,/data-agenda-action\]:focus-visible/);
 assert.match(css,/data-agenda-action\]:disabled/);
});
test("detalhes móveis realçam horário, OS, técnico e lembrete, sem confundir estados",()=>{
 assert.match(view,/className=\{styles.eventOrderRef\}>\{order.id\}/);
 assert.match(view,/className=\{styles.tomorrowCount\}>\{list.length\}/);
 assert.match(css,/\.timeChip\.timeMissing\{background:#45300b!important;color:#fde68a/);
 assert.match(css,/\.eventClient\{display:block;width:100%;text-align:left!important/);
 assert.match(css,/\.quickCardActions :is\(a,button\)\[data-agenda-action\]\{flex:1 1 auto;min-height:42px/);
 const block=css.slice(css.indexOf("/* Functional accents"),css.indexOf("/* Desktop density:"));
 assert.ok(block.split("\n").filter(l=>l.includes(":global")).every(l=>l.includes('not([data-proar-high-contrast="true"])')));
 assert.match(block,/forced-colors:none/);
});

test("cliente vem primeiro nos cards completos, sem duplicar nome nos compactos",()=>{
 const start=view.indexOf("{!compact&&<span className={styles.customerHeader}");
 const time=view.indexOf("<span className={styles.eventTime}",start);
 const compact=view.indexOf("{compact&&<strong className={styles.eventClient}>{currentClient}</strong>}",time);
 assert.ok(start>=0&&time>start&&compact>time);
 assert.match(view,/customerHeading\}><small>Cliente<\/small><strong className=\{styles.eventClient\}>\{currentClient\}<\/strong>/);
 assert.match(css,/\.customerHeading \.eventClient\{font-size:16px!important;font-weight:800!important;line-height:1.25;overflow-wrap:anywhere/);
 assert.match(css,/\.customerHeader\{display:flex!important;width:100%;max-width:100%/);
});
