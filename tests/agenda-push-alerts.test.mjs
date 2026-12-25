import test from "node:test";
import assert from "node:assert/strict";
import {agendaPushSignals,newAgendaPush} from "../lib/agenda-push-alerts.ts";
import {readFileSync} from "node:fs";
const now=Date.parse("2026-12-25T15:00:00Z"),company="C1"; // 12h BRT
const os={id:"OS1",date:"2026-12-25",time:"14:00",status:"Agendada"};
const snapshot=rows=>({_companyId:company,serviceOrders:rows});
test("today, upcoming and overdue use São Paulo schedule, with no completed or already started visits",()=>{
 const signals=agendaPushSignals(snapshot([os,{...os,id:"OS2",time:"10:00"},{...os,id:"OS3",date:"2026-12-26",time:"08:00"},{...os,id:"OS4",date:"2026-12-24",status:"Concluída"},{...os,id:"OS5",checkInAt:"2026-12-25T14:00:00Z"},{...os,id:"OS6",date:"2026-12-24",status:"Cancelada"}]),company,now);
 const r=newAgendaPush([],signals);
 assert.deepEqual(r.counts,{today:1,upcoming:2,overdue:1});
 assert.equal(newAgendaPush(r.keys,signals).changed,false);
 assert.ok(signals.every(signal=>/^[a-f0-9]{64}$/.test(signal.key)));
});
test("refuse ambiguous identity, tenant mismatch, invalid date and exclude drafts",()=>{
 assert.throws(()=>agendaPushSignals(snapshot([os]),"other",now));
 assert.throws(()=>agendaPushSignals({serviceOrders:[os]},company,now));
 assert.deepEqual(agendaPushSignals(snapshot([os,os,{...os,id:"OS2",date:"2026-02-30"},{...os,id:"OS3",status:"Rascunho"}]),company,now),[]);
});
test("rescheduling changes key and new missed start triggers a separate warning",()=>{
 const initial=agendaPushSignals(snapshot([os]),company,now),seen=newAgendaPush([],initial).keys;
 const rescheduled=agendaPushSignals(snapshot([{...os,time:"15:00"}]),company,now);
 assert.equal(newAgendaPush(seen,rescheduled).changed,true);
 const late=agendaPushSignals(snapshot([os]),company,Date.parse("2026-12-25T18:00:00Z"));
 assert.equal(newAgendaPush(seen,late).counts.overdue,1);
});
test("push consent and cron include agenda settings; worker only renders aggregated counts",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const store=read("lib/chatdesk-inbox-push-store.ts"),route=read("app/api/atendimento/webmail/push/route.ts"),worker=read("public/sw.js"),component=read("components/GlobalMessageAlerts.tsx");
 assert.match(route,/body\.includeAgenda===true/);assert.match(store,/lease\.includeAgenda/);assert.match(store,/newAgendaPush\(lease\.agendaKeys/);assert.match(store,/payload:\{channel:"agenda",counts:agenda\.counts\}/);
 assert.match(worker,/ProAR • Ordens de serviço/);assert.match(worker,/new URL\("\/\?tab=agenda",self\.location\.origin\)/);
 assert.match(component,/<InboxPushSettings companyId=\{companyId\}\/>/);
});
