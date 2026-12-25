import test from "node:test";
import assert from "node:assert/strict";
import {agendaOrderNotices,countAgendaNotices} from "../lib/agenda-order-notices.ts";
import {agendaPushSignals,newAgendaPush} from "../lib/agenda-push-alerts.ts";
import {readFileSync} from "node:fs";
const now=Date.parse("2026-12-25T15:00:00Z");
const row={id:"OS1",date:"2026-12-25",time:"14:00",client:"Cliente teste",service:"Higienização",status:"Agendada"};
const rows=[row,{...row,id:"OS2",time:"10:00"},{...row,id:"OS3",date:"2026-12-26",time:"08:00"},{...row,id:"OS4",checkInAt:"2026-12-25T12:00:00Z"}];
test("today and upcoming may overlap, but all view has one row per OS and overdue first",()=>{
 const notices=agendaOrderNotices(rows,now);
 assert.deepEqual(notices.map(x=>x.id),["OS2","OS1","OS3"]);
 assert.deepEqual(countAgendaNotices(notices),{unique:3,today:1,upcoming:2,overdue:1});
 assert.equal(notices[1].client,"Cliente teste");assert.deepEqual(notices[1].categories,["today","upcoming"]);
});
test("browser and push use the same category definitions without exposing names in encrypted push signal",()=>{
 const notices=countAgendaNotices(agendaOrderNotices(rows,now)),signals=agendaPushSignals({_companyId:"TENANT",serviceOrders:rows},"TENANT",now);
 const counts=newAgendaPush([],signals).counts;
 assert.deepEqual(counts,{today:notices.today,upcoming:notices.upcoming,overdue:notices.overdue});
 assert.ok(!JSON.stringify(signals).includes("Cliente teste"));
});
test("only verified agenda render categories and each row opens the explicit ID",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const page=read("app/page.tsx"),ui=read("components/GlobalMessageAlerts.tsx");
 assert.match(page,/agendaAllowed=\{canNavigateModule\("Ordens de serviço",authenticatedUser,effectiveEntitledModules\)\}/);
 assert.match(ui,/agendaAllowed&&agendaReady\?agendaRows:\[\]/);
 assert.match(ui,/recordId:row.id/);
 assert.match(ui,/Agenda ainda não sincronizada/);
});
