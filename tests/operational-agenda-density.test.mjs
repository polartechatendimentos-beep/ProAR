import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const css=readFileSync(new URL("../components/OperationalAgenda.module.css",import.meta.url),"utf8");
const block=css.slice(css.indexOf("/* Desktop density:"),css.indexOf("/* Calendário em primeiro lugar."));
test("agenda density is limited to desktop fine pointer and excludes TV/high contrast",()=>{
 assert.match(block,/min-width:701px\).*pointer:fine.*forced-colors:none/);
 const rules=block.split("\n").filter(l=>l.includes(":global"));
 assert.ok(rules.length>=10);
 assert.ok(rules.every(l=>l.includes('not([data-proar-high-contrast="true"])')&&l.includes(".agenda.agenda:not(:fullscreen)")));
 assert.doesNotMatch(block,/\b(?:background|color|font-size|display)\s*:/);
});
test("agenda top spacing decreases without reducing navigation hit areas below 30px",()=>{
 for(const pattern of [/\.hero\{\s*padding:8px 12px;gap:12px;margin-bottom:10px/,/\.stats>:is\(div,button\)\{\s*min-height:64px;padding:9px 12px/,/\.heroActions :is\(button,a\)\{\s*min-height:34px/,/\.navigation button\{\s*min-height:32px/,/\.modes button\{\s*min-height:30px/,/\.filters\{\s*padding:8px 10px/])assert.match(block,pattern);
});
test("four metric cards use one row from 1000px desktop while mobile keeps its existing layout",()=>{
 assert.match(block,/min-width:1000px\).*pointer:fine[\s\S]*?\.stats\{\s*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
test("new Agenda filter grid stays within available width and follows accessibility constraints",()=>{
 const priority=css.slice(css.indexOf("/* Calendário em primeiro lugar."),css.indexOf("/* Compact calendar cards:"));
 assert.match(priority,/grid-template-columns:minmax\(200px,1\.65fr\) repeat\(3,minmax\(115px,1fr\)\)/);
 assert.match(priority,/min-width:701px\) and \(max-width:900px\).*pointer:fine/);
 assert.match(priority,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(priority,/\.filters :is\(input,select\)\{width:100%;min-width:0;min-height:34px;height:34px/);
 const rules=priority.split("\n").filter(l=>l.includes(":global"));
 assert.ok(rules.every(l=>l.includes('not([data-proar-high-contrast="true"])')&&l.includes(".agenda.agenda:not(:fullscreen)")));
});
