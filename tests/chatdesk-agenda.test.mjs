import assert from "node:assert/strict";
import test from "node:test";
import { chatAgendaAvailability, chatAgendaTechnicians } from "../lib/chatdesk-agenda.ts";

const phone = "5517999990000";
const date = "2026-12-11";
const now = new Date(date+"T10:00Z");
const state = {
  customers:[{id:"C1",phone,name:"Cliente fictício"}],
  moduleRecords:{"Funcionários":[{id:"T1",name:"Técnico fictício"}]},
  serviceOrders:[
    {date,time:"08:30",durationMinutes:30,employeeId:"T1",customerId:"C2"},
    {date,time:"09:30",durationMinutes:30,employeeId:"T2",customerId:"C1"},
  ],
};
test("filtra equipes pelas competências confirmadas, recusa especialidade desconhecida e ignora homônimos", () => {
  const data = {...state,moduleRecords:{"Funcionários":[
    {id:"A",name:"Ana",status:"Ativo",serviceCompetencies:["Higienização"]},
    {id:"B",name:"Beto",status:"Inativo",serviceCompetencies:["Higienização"]},
    {id:"C",name:"Caio",status:"Ativo",serviceCompetencies:["Manutenção preventiva (PMOC)"]},
    {id:"D",name:"Dani",status:"Ativo"},
    {id:"E",name:"Eva",status:"Ativo",serviceCompetencies:["Higienização"]},
    {id:"F",name:"Eva",status:"Ativo"},
  ]}};
  assert.deepEqual(chatAgendaTechnicians(data,"Higienização"),[{id:"A",name:"Ana"}]);
  assert.deepEqual(chatAgendaTechnicians(data,"Manutenção preventiva (PMOC)"),[{id:"C",name:"Caio"}]);
  assert.throws(() => chatAgendaTechnicians(data,"Desconhecido"),/especialidade cadastrada/);
});
test("sugere horários conforme duração e elimina conflitos do técnico e do cliente", () => {
  const original = structuredClone(state);
  const query = duration => chatAgendaAvailability(state,phone,date,"08:00","10:30",duration,"T1",now);
  assert.deepEqual(query(30).slots.map(slot => slot.start),["08:00","09:00","10:00"]);
  assert.deepEqual(query(45).slots,[]);
  assert.deepEqual(state,original);
});
test("recusa horário passado, técnico inválido e agenda incompleta", () => {
  const input = {...state,serviceOrders:[{date,time:"08:30",employeeId:"T1"}]};
  assert.deepEqual(chatAgendaAvailability(input,phone,date,"08:00","10:30",30,"T1",now),{slots:[],incomplete:true});
  assert.throws(() => chatAgendaAvailability(state,phone,date,"08:00","10:30",30,"T2",now),/técnico/);
  assert.throws(() => chatAgendaAvailability(state,phone,"2026-12-10","08:00","10:30",30,"T1",now),/Informe data/);
});

test("sugere somente a disponibilidade simultânea de dois técnicos distintos", () => {
  const team = {...state,moduleRecords:{"Funcionários":[...state.moduleRecords["Funcionários"],{id:"T2",name:"Segundo técnico",status:"Ativo"}]},
    serviceOrders:[
      {date,time:"08:00",durationMinutes:30,employeeId:"T1"},
      {date,time:"08:30",durationMinutes:30,technicianIds:["T3","T2"]},
    ]};
  const query = id => chatAgendaAvailability(team,phone,date,"08:00","09:30",30,"T1",now,undefined,id);
  assert.deepEqual(query("T2").slots,[{start:"09:00",end:"09:30"}]);
  assert.throws(()=>query("T1"),/distintos/);
  assert.throws(()=>query("inexistente"),/cadastro único/);
});
test("considera o deslocamento antes e depois das visitas do técnico", () => {
  const visit = {date,time:"09:00",durationMinutes:30,employeeId:"T1",address:"Rua A, 10"};
  const other = {date,time:"10:15",durationMinutes:15,employeeId:"T2",customerId:"C1",address:"Rua B, 20"};
  const query = (address, length = 15) => chatAgendaAvailability({...state,serviceOrders:[visit,other]},phone,date,"08:30","11:00",15,"T1",now,{address,minutes:length});
  const distant = query("Rua C, 30").slots.map(slot => slot.start);
  assert.ok(distant.includes("08:30"));
  assert.ok(!distant.includes("08:45"));
  assert.ok(!distant.includes("09:30"));
  assert.ok(distant.includes("09:45"));
  assert.ok(distant.includes("10:00"));
  assert.ok(distant.includes("10:30"));
  assert.ok(query("rua a, 10").slots.some(slot => slot.start === "09:30"));
  assert.throws(() => query("Rua C, 30", 241), /estimativa de deslocamento/);
});
