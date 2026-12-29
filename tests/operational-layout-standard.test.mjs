import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {confirmedCustomerRecords,technicianBoard} from "../lib/operational-layout.ts";
import {inferFeedbackTone,operationalFeedbackPresentation} from "../lib/ui-feedback.ts";
const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
test("quick customer panel never infers matching names or reveals ungranted module counts",()=>{
 const rows=[{id:"os1",customerId:"a",date:"2026-12-27"},{id:"os2",customerId:"b"},{id:"legacy",name:"CLIENTE A"},{id:"os3",customerId:"a",date:"2026-12-29"}];
 assert.deepEqual(confirmedCustomerRecords(rows,"a").latest.map(x=>x.id),["os3","os1"]);
 assert.equal(confirmedCustomerRecords(rows,"a").count,2);
 assert.equal(confirmedCustomerRecords(undefined,"a"),null);
 assert.equal(confirmedCustomerRecords(rows,""),null);
});
test("agenda suggestions look at all loaded orders, not merely the filtered cards",()=>{
 const now=new Date("2026-12-28T12:00:00Z"),date="2026-12-30",staff=[{id:"e",name:"Técnico",status:"Ativo",employeeRole:"Técnico de Campo",workdayStart:"08:00",workdayEnd:"12:00"}];
 const order={id:"x",client:"A",unit:"",service:"Manutenção",tech:"Técnico",date,time:"08:00",address:"A",status:"Agendada",tone:"",estimatedDurationMinutes:120};
 const rows=technicianBoard(staff,[order],[{...order,id:"other",time:"10:00"}],date,"2026-12-28",true,true,now);
 assert.equal(rows[0].occupied,1);
 assert.ok(rows[0].slots.length>0);
 assert.ok(rows[0].slots.every(time=>time>="10:00"));
 for(const changed of [{...order,estimatedDurationMinutes:undefined},{...order,time:""}])assert.deepEqual(technicianBoard(staff,[changed],[order],date,"2026-12-28",true,true,now)[0].slots,[]);
 assert.deepEqual(technicianBoard(staff,[order],[order],date,"2026-12-28",false,false,now)[0].slots,[]);
 assert.deepEqual(technicianBoard([{...staff[0],workdayEnd:""}],[],[order],date,"2026-12-28",true,false,now)[0].slots,[]);
});
test("unassigned, inactive and unknown working hours do not fabricate availability",()=>{
 const day="2026-12-30",now=new Date("2026-12-28T12:00:00Z"),staff=[{id:"e",name:"A",status:"Ativo",employeeRole:"Técnico de Campo",workdayStart:"08:00",workdayEnd:"10:00"},{id:"b",name:"B",status:"Inativo",employeeRole:"Técnico de Campo",workdayStart:"08:00",workdayEnd:"10:00"}];
 const groups=technicianBoard(staff,[],[],day,"2026-12-28",true,false,now);
 assert.deepEqual(groups.map(x=>x.name),["A"]);
 assert.ok(groups[0].slots.includes("08:00"));
});
test("processing/local draft/failure messages never appear as confirmed saving",()=>{
 assert.equal(inferFeedbackTone("Salvando dados…"),"info");
 let item=operationalFeedbackPresentation({message:"Salvando…",tone:"success"});assert.equal(item.tone,"info");assert.equal(item.title,"Em andamento");
 item=operationalFeedbackPresentation({message:"Alteração guardada neste aparelho. Aguardando sincronização.",tone:"success"});assert.equal(item.tone,"warning");assert.equal(item.title,"Aguardando sincronização");
 item=operationalFeedbackPresentation({message:"Falha ao salvar",tone:"success"});assert.equal(item.tone,"error");assert.match(item.detail,/confira se o registro/);
 assert.equal(operationalFeedbackPresentation({message:"Cliente salvo com sucesso",tone:"success"}).title,"Salvo com sucesso");
});
test("header only shows authorized primary action, drawer links stay scoped",()=>{
 const page=read("app/page.tsx");
 assert.match(page,/standardPrimary=!planBlocked&&!mobileBlocked/);
 assert.match(page,/hasAction\("Clientes","Criar"\)/);
 assert.match(page,/quickCustomerSelection\?\.scope===localScope/);
 assert.match(page,/quickRelatedAccess\.equipment\?moduleRecords\.Equipamentos:undefined/);
 assert.match(page,/OperationalRowMenu label=/);
 assert.match(read("components/OperationalAgenda.tsx"),/technicianBoard\(canManageField\?technicianProfiles:\[\],orders,visible,day,today,canManageField&&tvDataStatus==="synced"/);
 assert.match(page,/headerPrimary\?\:boolean/);
});
test("standard lists retain sticky headings, touch size and print layout; dialog actions are accessible",()=>{
 const css=read("app/operational-layout-standard.css"),ui=read("components/OperationalLayout.tsx");
 assert.match(css,/thead th\{position:sticky;top:0/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/@media print/);
 assert.match(ui,/aria-haspopup="dialog"/);
 assert.match(ui,/onClose=\{\(\)=>trigger\.current\?\.focus\(\)\}/);
 assert.match(ui,/if\(!group\)return null/);
});
