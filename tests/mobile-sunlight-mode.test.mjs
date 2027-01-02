import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync(new URL("../components/ProARFieldMobile.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../components/ProARFieldMobile.module.css",import.meta.url),"utf8");
test("sunlight toggle has accessible pressed state",()=>{assert.match(ui,/aria-pressed=\{sunlightMode\}/);assert.match(ui,/setSunlightMode\(value=>!value\)/);});
test("sunlight semantic palette maintains AA contrast and visible keyboard focus",()=>{
 const sunlight=css.slice(css.lastIndexOf("/* Mobile 2027"));
 const token=name=>{const m=sunlight.match(new RegExp("--"+name+":(#[a-f0-9]{3,6})[;}]","i"));assert.ok(m,name);return m[1];};
 const lum=hex=>{let h=hex.slice(1);if(h.length===3)h=h.split("").map(c=>c+c).join("");return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0);};
 const ratio=(bg,fg)=>(Math.max(lum(bg),lum(fg))+.05)/(Math.min(lum(bg),lum(fg))+.05);
 for(const [bg,fg] of [["field-bg","field-text"],["field-sun-action","field-sun-on-action"],["field-sun-warn-bg","field-sun-warn-text"],["field-sun-alert-bg","field-sun-alert-text"],["field-sun-ok-bg","field-sun-ok-text"],["field-sun-info-bg","field-sun-info-text"]]){
  assert.ok(ratio(token(bg),token(fg))>=4.5,bg+" contrast");
 }
 assert.match(css,/\.app\.sunlightMode :is\(button,a,input,textarea,select,summary\):focus-visible\{outline:3px solid #075985/);
 assert.match(css,/\.app\.sunlightMode :is\(\.error,\.statusAlert\)\{background:var\(--field-sun-alert-bg\)!important;color:var\(--field-sun-alert-text\)/);
 assert.doesNotMatch(css,/\.sunlightMode :is\(p, span, small, label, strong, h1, h2, h3, dt, dd\) \{ color: #000 !important/);
});
