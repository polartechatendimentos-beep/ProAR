import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {orderDetailAreas,orderWorkspaceTabs,orderSectionTone,orderMobileStatusTone} from "../lib/os-detail-layout.ts";
test("compact selectors retain all order areas and editor tabs",()=>{
 assert.deepEqual(orderDetailAreas,["Ordem","Comunicação","Execução","PMOC","Contratos","Retornos","Relatórios"]);
 assert.deepEqual(orderWorkspaceTabs,["Resumo","Serviços","Equipamentos","Diagnóstico","Fotos","Histórico","Financeiro","Docs"]);
 assert.equal(orderSectionTone("Diagnóstico"),"violet");
 assert.equal(orderSectionTone("Serviços"),"emerald");
});
test("mobile status presentation is semantic without changing business statuses",()=>{
 assert.equal(orderMobileStatusTone("Agendada"),"emerald");
 assert.equal(orderMobileStatusTone("Aguardando pagamento"),"amber");
 assert.equal(orderMobileStatusTone("Atrasada"),"rose");
 assert.equal(orderMobileStatusTone("Cancelada"),"rose");
 assert.equal(orderMobileStatusTone("Em andamento"),"violet");
 assert.equal(orderMobileStatusTone("Desconhecida"),"neutral");
});
test("mobile order has a single scroll area and shared save controls outside it",()=>{
 const page=readFileSync("app/page.tsx","utf8"),editor=readFileSync("components/ServiceOrderWorkspace.tsx","utf8"),css=readFileSync("app/operational-layout-standard.css","utf8");
 assert.match(page,/className="os-detail-scroll"/);
 assert.match(page,/mobileSaveSlot=\{mobileSaveSlot\}/);
 assert.match(page,/className="os-mobile-save-slot" ref=\{setMobileSaveSlot\}/);
 assert.match(page,/orderDetailAreas.map\(tab=><option/);
 assert.match(editor,/mobileSaveSlot&&createPortal\(saveControls,mobileSaveSlot\)/);
 assert.match(editor,/disabled=\{!canEdit \|\| saving \|\| labelPhotoPending>0 \|\| !dirty \|\| scheduleInvalid\} onClick=\{\(\) => void save\(\)\}/);
 assert.match(editor,/pendingChecks.map\(renderCloseCheck\)/);
 assert.match(editor,/readyChecks.map\(renderCloseCheck\)/);
 assert.match(editor,/className="os-field-wide os-address-field"/);
 assert.match(css,/\.os-detail-scroll\{display:block;min-height:0;min-width:0;flex:1 1 auto;overflow-y:auto/);
 assert.match(css,/\.os-mobile-save-slot\{display:block;flex:none/);
 assert.match(css,/\.os-field-wide\{grid-column:1\/-1\}/);
});
