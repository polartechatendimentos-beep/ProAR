import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = p => readFile(new URL("../"+p,import.meta.url),"utf8");
test("diretório de OS conserva prioridade, revisão, situação e operações em sete colunas operacionais e valor restrito",async()=>{
 const page=await source("app/page.tsx");
 const css=await source("app/audit-visual-layout.css");
 const table=page.slice(page.indexOf('className="table-wrap os-desktop-list os-responsive-directory"'),page.indexOf("<ServiceOrderMobileList",page.indexOf('className="table-wrap os-desktop-list os-responsive-directory"')));
 assert.equal([...table.matchAll(/<th>/g)].length,8);
 assert.match(table,/showAmount&&<th>VALOR REGISTRADO<\/th>/);
 assert.equal([...table.matchAll(/<td>/g)].length,8);
 assert.match(table,/showAmount&&<td><OrderListAmount order=\{order\}/);
 assert.match(table,/order\.priority/);
 assert.match(table,/reviewDate/);
 assert.match(table,/order\.status/);
 assert.match(table,/orderActions\(order\)/);
 assert.match(css,/\.os-responsive-directory :is\(th,td\):last-child\{position:sticky;right:0/);
 assert.match(page,/<ServiceOrderMobileList orders=\{pageOrders\}/);
});
test("financeiro usa uma linha de revisão específica e navegação que quebra sem ocultar abas",async()=>{
 const page=await source("components/OperationalFinance.tsx");
 const css=await source("app/audit-visual-layout.css");
 assert.match(page,/finance-legacy-review/);
 assert.match(page,/finance-legacy-action/);
 assert.match(page,/setModal\(\{action:"history",record\}\)/);
 assert.match(css,/finance-legacy-review \.workday-list button\{\s*display:grid!important;grid-template-columns:minmax\(0,1fr\) auto!important/);
 assert.match(css,/finance-main-tabs,\.finance-sub-tabs\)\{display:flex!important;flex-wrap:wrap!important/);
});
test("atendimento distingue número real da caixa, setor e origem legada nas duas filas",async()=>{
 const main=await source("app/atendimento/page.tsx");
 const extra=await source("app/atendimento/AdditionalWhatsAppInbox.tsx");
 assert.match(main,/<InboxQueueTitle className=\{styles\.queueTitle\} count=\{unifiedRows.length\} scope=/);
 assert.match(main,/formatWhatsAppNumber\(principalNumber\)/);
 assert.match(main,/Setor: \{item\.sector\}/);
 assert.match(main,/hasLegacyWhatsAppHistory\(item\)&&<small className=\{styles\.originReview\}/);
 assert.match(extra,/hasLegacyWhatsAppHistory\(item\)&&<small data-origin-review="true"/);
 assert.match(main,/expectedAccountNumber:principalNumber/);
});
test("catálogo distingue soma dos preços de receita e busca pelas informações do item",async()=>{
 const page=await source("app/page.tsx");
 assert.match(page,/SOMA DOS PREÇOS CADASTRADOS/);
 assert.match(page,/GRUPO \/ CATEGORIA/);
 assert.match(page,/PREÇO UNITÁRIO/);
 assert.match(page,/record\.productGroup \|\| ""/);
 assert.match(page,/Buscar por código, nome ou grupo/);
});
