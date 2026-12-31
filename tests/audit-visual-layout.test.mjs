import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readDashboardAttendanceQueue,dashboardAttendanceQueueLabel} from "../lib/dashboard-attendance-queue.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("dashboard uses entire waiting queue and never interprets missing/partial data as zero",()=>{
 const day="2026-12-23";
 assert.equal(dashboardAttendanceQueueLabel(readDashboardAttendanceQueue(day,{waiting:11,complete:true}),day,false),"11 conversa(s) sem resposta");
 assert.match(dashboardAttendanceQueueLabel(readDashboardAttendanceQueue(day,{waiting:0,complete:false}),day,false),/total indisponível/);
 assert.match(dashboardAttendanceQueueLabel(readDashboardAttendanceQueue(day,{waiting:11,complete:false}),day,false),/Pelo menos 11/);
 for(const queue of [null,undefined,{waiting:-1},{waiting:"11"},{waiting:1.5}]) assert.equal(readDashboardAttendanceQueue(day,queue),null);
 assert.match(dashboardAttendanceQueueLabel(null,day,true),/indisponível/);
 assert.match(dashboardAttendanceQueueLabel(null,day,false),/Conferindo/);
 assert.match(dashboardAttendanceQueueLabel({day:"2026-12-22",total:11,complete:true},day,false),/Conferindo/);
});
test("dashboard prioritises daily work, expands overdue details and uses loading labels",()=>{
 const src=read("components/DashboardWorkspace.tsx");
 assert.ok(src.indexOf('className="content-grid"')<src.indexOf("<OverduePanel"));
 assert.match(src,/metricsReady\?String\(countFor/);
 assert.match(src,/readDashboardAttendanceQueue\(digest.today,digest.queue\)/);
 const card=read("components/OverduePanel.tsx");
 assert.match(card,/aria-expanded=\{expanded\}/);
 assert.match(card,/hidden=\{!expanded\}/);
 assert.match(read("app/audit-visual-layout.css"),/\.overdue-columns\[hidden\]\{display:none!important\}/);
});
test("compact Agenda leaves full service accessible and Brazilian reference date control visible",()=>{
 const css=read("components/OperationalAgenda.module.css");
 const src=read("components/OperationalAgenda.tsx");
 assert.match(css,/\.event\.compact :is\(\.eventClient,\.eventService,\.eventContext\)/);
 assert.match(css,/-webkit-line-clamp:2/);
 assert.match(src,/title=\{"Abrir "\+order.id\+" — "\+currentClient\+" • "\+service/);
 assert.match(src,/<BrazilianScheduleInput kind="date" keepLastValid aria-label="Data de referência"/);
});
test("OS advanced indicators remain accessible in a disclosure before actual order list",()=>{
 const src=read("app/page.tsx");
 const start=src.indexOf('className="os-operations-details"');
 assert.ok(start>0);
 assert.ok(src.indexOf("Indicadores de atendimento do mês",start)>start);
 assert.ok(src.indexOf('className="panel customer-panel os-list-panel"',start)>start);
 assert.match(src,/<details className="os-operations-details"><summary>/);
});
test("automation onboarding drafts disabled templates without action or send",()=>{
 const src=read("app/automacoes/page.tsx");
 assert.match(src,/setupChoices\.map\(model=>[\s\S]{0,180}reset\(\{\.\.\.model,enabled:false\}\)/);
 assert.match(src,/Fluxo cadastrado não comprova execução/);
});
