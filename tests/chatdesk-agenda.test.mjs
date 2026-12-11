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
