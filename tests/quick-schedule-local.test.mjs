import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {agendaToday} from "../lib/agenda-calendar.ts";
import {candidateQuickSlots,parseQuickSchedule,QuickScheduleInputError} from "../lib/quick-schedule-local.ts";
const requestText="Agendar Maria Rosa - instalação dos dois ar condicionado que está na loja - terça feira que vem";
const now=new Date("2026-12-03T18:00:00Z");
const tech={id:"FUN-1",name:"Técnico QA",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00"};
const busy={id:"#OS-1",date:"2026-12-08",time:"08:00",employeeId:tech.id,tech:"",estimatedDurationMinutes:150,status:"Agendada"};
test("exact request preserves two appliances and store context and does not invent address/time",()=>{
 const result=parseQuickSchedule(requestText,now);
 assert.equal(result.fields.client.name,"Maria Rosa");
 assert.equal(result.fields.appointment.date,"2026-12-08");
 assert.equal(result.fields.appointment.service,"Instalação");
 assert.equal(result.fields.appointment.equipment,"dois ar condicionado");
 assert.match(result.fields.appointment.notes,/loja/);
 assert.equal(result.fields.appointment.time,null);assert.equal(result.fields.address.street,null);
});
test("explicit address and time survive, while multiple visits and past/invalid dates do not generate bookings",()=>{
 const {fields}=parseQuickSchedule("Agendar Maria Rosa, Rua João Paulo II, 3017, Mirassol - instalação amanhã às 14h30",now);
 assert.equal(fields.address.street,"Rua João Paulo II");assert.equal(fields.address.number,"3017");assert.equal(fields.address.complement,"Mirassol");
 assert.equal(fields.appointment.date,"2026-12-04");assert.equal(fields.appointment.time,"14:30");
 for(const value of ["31/11/2026","2026-12-01","quinta feira"])assert.equal(parseQuickSchedule(`Agendar Maria Rosa - instalar - ${value}`,now).fields.appointment.date,null);
 for(const value of ["reagendar OS-15999","Agendar Maria Rosa instalação terça e quinta","Agendar Maria Rosa retirada e instalação terça","Agendar Maria Rosa terça às 14h e 16h"])assert.throws(()=>parseQuickSchedule(value,now),QuickScheduleInputError);
});
test("native candidates respect explicit working windows, legacy OS occupancy and unknown scope",()=>{
 const date="2026-12-08";
 assert.equal(candidateQuickSlots([busy],[tech],date,"09:00",now).length,0);
 assert.equal(candidateQuickSlots([busy],[tech],date,null,now)[0].time,"10:30");
 assert.equal(candidateQuickSlots([],[{...tech,workdayStart:undefined}],date,null,now).length,0);
 assert.equal(candidateQuickSlots([{...busy,time:""}],[tech],date,null,now).length,0);
 assert.equal(candidateQuickSlots([],[tech,{...tech,id:"FUN-2"}],date,null,now).length,0);
 for(const status of ["Em férias","Afastado","",undefined,"Desconhecido"])assert.equal(candidateQuickSlots([],[{...tech,status}],date,null,now).length,0);
 assert.equal(candidateQuickSlots([],[tech],"2026-12-05","10:00",now).length,0);
 assert.equal(candidateQuickSlots([],[tech],"2026-12-06",null,now).length,0);
});
test("Agenda's actual parse endpoint works without integration credentials and uses native state only",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/quick-schedule/parse/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let reads=0,scoped="Administrador";
 const fakeDate=class extends Date{constructor(...args){super(...args.length?args:[now.toISOString()]);}};
 const handler=runInNewContext(source+"\nPOST",{
  Date:fakeDate,NextResponse:{json:Response.json},createHash,agendaToday,parseQuickSchedule,QuickScheduleInputError,candidateQuickSlots,
  requirePermission:()=>({ok:true,session:{companyId:"tenant-fixture",role:scoped}}),hasPermission:()=>true,
  getState:async()=>{reads++;return Response.json({state:{_revision:2,serviceOrders:[busy],moduleRecords:{Funcionários:[tech]}}});},
 });
 const requested={text:async()=>JSON.stringify({text:requestText,now:"1900-01-01"})};
 const result=await (await handler(requested)).json();
 assert.equal(result.mode,"local");assert.equal(result.fields.appointment.date,"2026-12-08");
 assert.equal(result.slots[0].time,"10:30");assert.match(result.requestKey,/^[a-f0-9-]{36}$/);assert.equal(reads,1);
 assert.equal((await (await handler(requested)).json()).requestKey,result.requestKey);
 scoped="Técnico";const restricted=await (await handler(requested)).json();
 assert.equal(restricted.checked,false);assert.deepEqual(restricted.slots,[]);assert.equal(reads,2);
});

test("date and time before contact preserve person, role, organization and quotation intent",()=>{
 const result=parseQuickSchedule("Agendar terça feira 09:00- João Silva porteiro Empresa Exemplo - orçamento de instalação de ar condicionado",new Date("2026-12-12T01:16:00Z"));
 const {client,address,appointment}=result.fields;
 assert.equal(client.name,"João Silva");
 assert.equal(client.contactRole,"porteiro");
 assert.equal(client.organization,"Empresa Exemplo");
 assert.equal(appointment.service,"Vistoria / orçamento");
 assert.equal(appointment.date,"2026-12-15");
 assert.equal(appointment.time,"09:00");
 assert.match(appointment.notes,/instalação de ar condicionado/);
 assert.match(appointment.notes,/Empresa Exemplo/);
 assert.equal(address.street,null);
 assert.equal(address.number,null);
});
test("date-first request without contact does not invent a customer",()=>{
 const {fields}=parseQuickSchedule("Agendar terça feira 09:00 - orçamento de instalação",new Date("2026-12-12T01:16:00Z"));
 assert.equal(fields.client.name,null);
 assert.equal(fields.appointment.service,"Vistoria / orçamento");
});

test("service-first request keeps the contact distinct from the service and requested time",()=>{
 const {fields}=parseQuickSchedule("Visita para orçamento de instalação de ar condicionado, João Santana, 15/12 às 09:00",new Date("2026-12-12T15:00:00Z"));
 assert.equal(fields.client.name,"João Santana");
 assert.equal(fields.appointment.service,"Vistoria / orçamento");
 assert.equal(fields.appointment.date,"2026-12-15");
 assert.equal(fields.appointment.time,"09:00");
 assert.match(fields.appointment.notes,/instalação de ar condicionado/);
});
test("task fragments do not become new customer names",()=>{
 const date=new Date("2026-12-12T15:00:00Z");
 for(const input of ["Visita para orçamento de instalação de ar condicionado 15/12 às 09:00","Agendar visita para orçamento, terça-feira às 09:00"]){
  assert.equal(parseQuickSchedule(input,date).fields.client.name,null);
 }
});
