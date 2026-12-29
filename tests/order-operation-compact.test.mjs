import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {filterOrderCatalog,quickOrderPhone,orderCatalogSubtotal} from "../lib/order-compact-layout.ts";
const read=(file)=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
test("catalog search accepts accents, tokens, codes and category",()=>{
 const items=[{id:"a",name:"Execução de drenagem",sku:"00.12",category:"Instalação"},{id:"b",name:"Bomba de dreno",category:"Produto"}];
 assert.deepEqual(filterOrderCatalog(items,"execucao instalacao").map(x=>x.id),["a"]);
 assert.deepEqual(filterOrderCatalog(items,"00.12").map(x=>x.id),["a"]);
 assert.deepEqual(filterOrderCatalog(items,"dreno bomba").map(x=>x.id),["b"]);
});
test("explicit new-contact shortcut carries a plausible phone, never a formatted document",()=>{
 assert.equal(quickOrderPhone("+55 (17) 99280-5555"),"17992805555");
 assert.equal(quickOrderPhone("17 2122-2806"),"1721222806");
 for(const value of ["12.345.678/0001-00","123.456.789-10","000","Allan Perin","17 99280-5555 excesso"])assert.equal(quickOrderPhone(value),"");
 const search=read("components/CustomerLocationSearch.tsx");
 assert.match(search,/onClick=\{\(\)=>\{setOpen\(false\);onCreateWithPhone\?\.\(newPhone\)/);
 assert.match(search,/options\.length===1\)choose\(options\[0\]\)/);
});
test("displayed line total matches quantity and price without changing them",()=>{
 assert.equal(orderCatalogSubtotal(200,2),400);
 assert.equal(orderCatalogSubtotal(19.25,0.5),9.625);
 assert.equal(orderCatalogSubtotal(200,undefined),200);
 assert.equal(orderCatalogSubtotal("invalid",2),0);
});
test("basic OS has directly editable address, date, time, assignment and selected items",()=>{
 const page=read("app/page.tsx"),start=page.indexOf('{orderTab === "Geral" && <div className="os-create-general">');
 const end=page.indexOf('{orderTab === "Configurações"',start);
 const basic=page.slice(start,end);
 assert.match(basic,/os-create-visit-address/);
 assert.match(basic,/data-os-field="technician"/);
 assert.match(basic,/renderOrderItemRows\(selectedOrderItems\)/);
 assert.match(basic,/renderOrderProductPicker\(\)/);
 assert.doesNotMatch(basic,/setOrderTab\("Serviços e produtos"\)/);
 assert.equal((basic.match(/data-os-field="technician"/g)||[]).length,1);
 assert.match(page,/servicePickerIds\]\); setServicePickerIds\(\[\]\)/);
 assert.match(page,/saveNewOrder\("Rascunho",true\)/);
 assert.match(page,/orderCreationProblem\(/);
});
test("mobile footer keeps total and both accessible actions in distinct rows",()=>{
 const css=read("app/order-operation-compact.css");
 assert.match(css,/\.os-create-footer-summary>strong\{display:block!important;grid-row:1;grid-column:1\/-1/);
 assert.match(css,/\.os-create-footer-secondary\{grid-row:2;grid-column:1/);
 assert.match(css,/\.os-create-schedule-action\{grid-row:2;grid-column:2/);
 assert.match(css,/overflow-x:hidden/);
});
test("sidebar shortcut and appearance use the same persisted state",()=>{
 const source=read("components/SystemAppearance.tsx");
 assert.match(source,/setCompact\(localStorage.getItem\("proar-sidebar-compact"\)==="true"\)/);
 assert.match(source,/localStorage.setItem\("proar-sidebar-compact",String\(next\)\)/);
 assert.match(source,/className="proar-sidebar-compact-toggle"/);
 assert.equal((source.match(/onClick=\{toggleCompact\}/g)||[]).length,2);
});
