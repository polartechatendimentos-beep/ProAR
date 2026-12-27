import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=p=>readFile(new URL("../"+p,import.meta.url),"utf8");

test("mobile mostra grupos de 20 OS, conserva busca e próximos atendimentos",async()=>{
 const page=await source("components/ProARFieldMobile.tsx");
 assert.match(page,/const orderPageSize=20/);
 assert.match(page,/sortedOrders\.slice\(0,visibleLimit\)/);
 assert.match(page,/Math\.min\(filtered\.length,visibleLimit\)\} de \{filtered\.length\}/);
 assert.match(page,/setVisibleLimit\(limit=>limit\+orderPageSize\)/);
 assert.match(page,/\["today","Hoje"\],\["upcoming","Próximas"\]/);
 assert.match(page,/filterFieldOrders\(orders,query,orderFilter,todayISO\(\)\)/);
});
test("obra tem atalhos para os painéis existentes sem desmontá-los e feedback de leitura",async()=>{
 const page=await source("app/page.tsx");
 const css=await source("app/obra-142.css");
 for(const id of ["obra-execucao","obra-materiais","obra-medicao","obra-financeiro","obra-unidades"]){
  assert.ok(page.includes('href="#'+id+'"'));
  assert.ok(page.includes('id="'+id+'"'));
 }
 assert.match(page,/className="work-online-loading" role="status"/);
 assert.match(css,/work-online-loading b\{color:var\(--ux-text\)!important/);
 assert.match(page,/purchaseSourceStatus==="synced"/);
});
test("agenda mantém cliente, serviço, técnico e data brasileira acessíveis",async()=>{
 const page=await source("components/OperationalAgenda.tsx");
 const css=await source("components/OperationalAgenda.module.css");
 assert.match(page,/aria-label=\{\["Abrir "\+order\.id,currentClient,service,validAgendaDate/);
 assert.match(page,/order\.tech\|\|"Sem técnico",status\.label\]/);
 assert.match(css,/\.week \.event\.compact :is\(\.eventClient,\.eventService\)\{-webkit-line-clamp:3/);
});
test("automações diferencia os fluxos ERP de Atendimento e oferece biblioteca recolhida",async()=>{
 const page=await source("app/automacoes/page.tsx");
 assert.match(page,/aria-label="Tipos de automação"/);
 assert.match(page,/ERP · Fluxos internos/);
 assert.match(page,/Atendimento · WhatsApp e IA/);
 assert.match(page,/href="#monitoramento-fluxos"/);
 assert.match(page,/details className=\{styles\.templateLibrary\}/);
 assert.match(page,/templates\.map\(t=>/);
});
