import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isInternalScheduleRequest,parseInternalQuery} from "../lib/proar-internal-assistant.ts";
import {parseQuickSchedule} from "../lib/quick-schedule-local.ts";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("intent to prepare schedule is separated from read-only queries and destructive requests",()=>{
 for(const input of ["Agendar Maria, amanhã às 14h","Por favor, agende uma visita","Criar uma OS","Abrir ordem de serviço","Prepare OS"]){
  assert.equal(isInternalScheduleRequest(input),true,input);
  assert.equal(parseInternalQuery(input),null,input);
 }
 for(const input of ["Agenda de amanhã","OS atrasadas","Cancelar OS","Reagendar visita","Qual a agenda de hoje?","Apagar OS"]){
  assert.equal(isInternalScheduleRequest(input),false,input);
 }
});
test("existing local parser preserves requested date and time without confirming availability",()=>{
 const r=parseQuickSchedule("Agendar Maria Silva, Rua São Pedro, 123, Mirassol, higienização, amanhã às 14h",new Date("2026-12-26T18:00:00Z"));
 assert.equal(r.fields.appointment.date,"2026-12-27");assert.equal(r.fields.appointment.time,"14:00");
});
test("assistant uses native review rather than independent mutation and disables automatic communication in new OS",()=>{
 const assistant=file("components/ChatGPTAssistant.tsx"),home=file("app/page.tsx"),quick=file("components/QuickScheduleAssistant.tsx");
 assert.match(assistant,/onPrepare\(\{\.\.\.seed,suppressCommunication:true\}\)/);
 assert.match(home,/hasAction\("Ordens de serviço","Criar"\).*?hasAction\("Clientes","Visualizar"\)/);
 assert.match(home,/setOrderSeed\(seed\);setModal\("Nova ordem de serviço"\);return true/);
 assert.equal((home.match(/useState\(!initialOrderSeed\?\.suppressCommunication\)/g)||[]).length,4);
 assert.match(quick,/useState\(initialText\.slice\(0,3000\)\)/);
 assert.match(quick,/existingOrder\?\.\(requestKey\)/);
 assert.doesNotMatch(quick,/\/api\/state/);
});
