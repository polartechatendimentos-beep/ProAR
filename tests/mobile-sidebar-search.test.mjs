import test from "node:test";
import assert from "node:assert/strict";
import {sidebarSearch,sidebarSearchMatches} from "../lib/sidebar-favorites.ts";
import {readFileSync} from "node:fs";
const items=[{name:"Ordens de serviço"},{name:"Serviços"},{name:"Vendas"},{name:"Produtos"},{name:"Licitações"},{name:"Financeiro"},{name:"Base Técnica"},{name:"PMOC e conformidade"}];
test("menu search accepts Portuguese accents, short aliases and multiple words",()=>{
 assert.deepEqual(sidebarSearch(items,"  licitacoes ",()=>true).map(x=>x.name),["Licitações"]);
 assert.deepEqual(sidebarSearch(items,"OS",()=>true).map(x=>x.name),["Ordens de serviço"]);
 assert.deepEqual(sidebarSearch(items,"pdv",()=>true).map(x=>x.name),["Vendas"]);
 assert.deepEqual(sidebarSearch(items,"base tecnica",()=>true).map(x=>x.name),["Base Técnica"]);
 assert.ok(sidebarSearchMatches("PMOC e conformidade","preventiva"));
});
test("search never bypasses the existing permission or plan check",()=>{
 assert.equal(sidebarSearch(items,"financeiro",name=>name!=="Financeiro").length,0);
 assert.ok(sidebarSearch(items,"",name=>name==="Vendas").every(x=>x.name==="Vendas"));
 assert.equal(sidebarSearch(items,"zzzz",()=>true).length,0);
});
test("menu search is local and the open drawer has Escape, focus return and background scroll protection",()=>{
 const page=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8"),css=readFileSync(new URL("../app/work-mode-layout.css",import.meta.url),"utf8");
 assert.match(page,/sidebarSearch\(navGroups\.flatMap\(group=>group\.items\),navQuery,allowed\)/);
 assert.match(page,/aria-label="Buscar módulo do menu"/);
 assert.match(page,/event.key==="Escape"[^]*?closeDrawer\(\)/);
 assert.match(page,/previous\.focus\(\{preventScroll:true\}\)/);
 assert.match(css,/:has\(\.app-shell #proar-modules-sidebar\.sidebar\.open\)[^}]*overflow:hidden!important/);
});
