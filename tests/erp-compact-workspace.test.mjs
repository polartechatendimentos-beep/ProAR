import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");

test("customer phone masks remain presentation-only; CSV continues using raw record values",()=>{
 const source=read("app/page.tsx");
 assert.ok(source.includes('formatBrazilPhone(c.phone||c.whatsapp)||"Não informado"'));
 assert.ok(source.includes('label:"Telefone",value:formatBrazilPhone(preview.phone)'));
 assert.ok(source.includes('filtered.map(c=>[c.name,c.doc,c.contact,c.phone,c.address,c.status].map(safe))'));
});
test("activity pagination bounds each view and resets on filters without removing detail access",()=>{
 const source=read("components/ActivityCenter.tsx");
 assert.match(source,/const PAGE_SIZE = 20/);
 assert.match(source,/filtered\.slice\(pageStart,pageStart\+PAGE_SIZE\)/);
 assert.match(source,/setPageIndex\(0\); setOpenDetails\(new Set\(\)\)/);
 assert.match(source,/className="activity-details" open=\{openDetails\.has/);
 assert.match(source,/aria-label="Paginação do histórico"/);
});
test("list-first advanced tools do not mount a second operational flow or write on expansion",()=>{
 const source=read("app/page.tsx");
 assert.match(source,/const listFirst=isPriceCatalog\|\|name==="Compras"/);
 assert.match(source,/!listFirst&&managementFlows\[name\]/);
 assert.match(source,/className="catalog-list-tools"><summary>/);
 assert.match(source,/className="purchase-operational-tools" data-purchase-tools="true"><summary>/);
 assert.doesNotMatch(source,/className="purchase-operational-tools"[^>]*(?:onClick|onToggle)=/);
});
