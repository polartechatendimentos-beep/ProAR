import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dashboardUpcomingOrders} from "../lib/dashboard-order-filters.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("próximas OS são abertas, futuras, válidas e ordenadas por data e hora",()=>{
 const order=(id,date,time,status="Agendada",tech="Kaio")=>({id,date,time,status,tech});
 const rows=[order("today","2026-12-27","08:00"),order("old","2026-12-26","08:00"),order("invalid","2026-02-30","08:00"),order("closed","2026-12-28","08:00","Concluída"),order("cancel","2026-12-28","08:00","Cancelada"),order("b","2026-12-28","10:00"),order("a","2026-12-28","08:00"),order("none","2026-12-28",""),order("later","2026-12-29","07:00"),order("other","2026-12-28","07:00","Agendada","Outro")];
 assert.deepEqual(dashboardUpcomingOrders(rows,"2026-12-27","Kaio","Todos",3).map(o=>o.id),["a","b","none"]);
 assert.deepEqual(dashboardUpcomingOrders(rows,"2026-12-27","Outro","Todos").map(o=>o.id),["other"]);
 assert.deepEqual(dashboardUpcomingOrders(rows,"2026-12-27","Todos","Concluída"),[]);
});
test("painel não apresenta horários livres como próximas OS e respeita leitura de dados",()=>{
 const page=read("components/DashboardWorkspace.tsx"),css=read("app/dashboard-accents.css");
 assert.match(page,/metricsReady&&!todayOrders\.length&&upcomingOrders\.length>0/);
 assert.match(page,/Agendamentos registrados, não horários disponíveis/);
 assert.match(css,/dashboard-operational-grid\{align-items:start!important\}/);
});
test("CRM separa áreas sem desmontar conteúdo já preenchido",()=>{
 const page=read("app/atendimento/ChatCrmPipeline.tsx"),css=read("app/atendimento/workspace.module.css");
 for(const view of ["funil","carteira","jornadas","relatorios"])assert.ok(page.includes('hidden={workspaceView!=="'+view+'"}'));
 assert.match(page,/hidden=\{workspaceView!=="carteira"\}>\{!denied&&children\}/);
 assert.match(page,/disabled=\{busy\|\|Boolean\(confirmation\)\}/);
 assert.match(css,/crmViewBody\[hidden\]\{display:none!important\}/);
});
test("catálogo oferece filtro de custos sem confundir ausência de valor e sem ampliar permissão",()=>{
 const page=read("app/page.tsx"),css=read("app/audit-visual-layout.css");
 assert.match(page,/isPriceCatalog&&catalogEditable&&missingCostOnly/);
 assert.match(page,/isPriceCatalog&&catalogEditable&&<small className="catalog-cost-indicator"/);
 assert.match(page,/Custo zero ou não informado/);
 assert.match(page,/typeof record\.cost==="number"&&Number\.isFinite\(record\.cost\)&&record\.cost>0/);
 assert.match(css,/catalog-directory-table :is\(th,td\):last-child\{position:sticky/);
});
