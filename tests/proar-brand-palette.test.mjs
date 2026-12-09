import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {brandTones,fieldBrandModules,moduleBrandTone} from "../lib/proar-brand-palette.ts";
import {orderVisualTone} from "../lib/proar-visual-status.ts";
const css=await readFile(new URL("../app/proar-brand-palette.css",import.meta.url),"utf8");
function luminance(hex) {
 const rgb=hex.match(/\w{2}/g).map(value=>parseInt(value,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
function contrast(a,b) {
 const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);
 return (values[0]+0.05)/(values[1]+0.05);
}
test("quinze cores únicas são usadas em módulos, com variantes para fundo claro e escuro",()=>{
 const samples=["Clientes","PMOC e conformidade","Agenda","Ordens de serviço","Compras","Equipamentos","Painel inicial","Base Técnica","Vendas","Configurações","Estoque","Licitações","Obras","Funcionários","Financeiro"].map(moduleBrandTone);
 assert.deepEqual([...new Set(samples)].sort(),[...brandTones].sort());
 assert.equal(moduleBrandTone("constructor"),undefined);
 assert.ok(Object.values(fieldBrandModules).every(n=>moduleBrandTone(n)));
 assert.ok(["Lembretes","Assistente local","Conexão"].every(n=>moduleBrandTone(n)));
 assert.equal(moduleBrandTone("E-mail"),"azul-oceano");
 for(const tone of brandTones) {
  for(const kind of ["swatch","on-dark","on-light"]) assert.match(css,new RegExp("--brand-"+kind+"-"+tone+":#[a-f0-9]{6}"));
  const dark=css.match(new RegExp("--brand-on-dark-"+tone+":#([a-f0-9]{6})"))[1];
  const light=css.match(new RegExp("--brand-on-light-"+tone+":#([a-f0-9]{6})"))[1];
  assert.ok(contrast(dark,"243746")>=4.5,tone+" escuro");
  assert.ok(contrast(light,"edf3f8")>=4.5,tone+" claro");
 }
});
test("cores de navegação não alteram sinalização operacional nem alto contraste",()=>{
 assert.equal(orderVisualTone("Atrasada"),"rose");
 assert.equal(orderVisualTone("Aguardando peça"),"amber");
 assert.equal(orderVisualTone("Concluída"),"emerald");
 assert.doesNotMatch(css,/\[data-(?:proar-tone|mail-tone)[=\]]/);
 assert.match(css,/forced-colors:none/);
 assert.match(css,/data-proar-high-contrast/);
 assert.match(css,/data-proar-accessible/);
});
