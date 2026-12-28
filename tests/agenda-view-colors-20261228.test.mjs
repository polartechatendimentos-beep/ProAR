import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const view=file("components/OperationalAgenda.tsx");
const css=file("components/OperationalAgenda.module.css");
test("seletor da agenda mantém seleção acessível e modo TV usa as mesmas cores",()=>{
 assert.match(view,/data-agenda-view=\{item\} aria-pressed=\{mode===item\}/);
 assert.match(view,/data-agenda-view=\{period\} aria-pressed=\{tvPeriod===period\}/);
 const expected={"Dia":"#38bdf8","Semana":"#a78bfa","Mês":"#34d399","Técnico":"#fbbf24","Lista":"#93c5fd"};
 const luminance=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[0.2126,0.7152,0.0722][i],0);
 const seen=new Set();
 for(const [mode,color] of Object.entries(expected)){
  assert.ok(css.includes('button[data-agenda-view="'+mode+'"]{--agenda-view-accent:'+color));
  assert.ok((luminance(color)+0.05)/(luminance("#071c28")+0.05)>=4.5);
  seen.add(color);
 }
 assert.equal(seen.size,5);
 assert.match(css,/data-agenda-view\]\[aria-pressed="true"\]/);
 assert.match(css,/data-agenda-view\]:focus-visible/);
 assert.match(css,/forced-colors:none/);
});
