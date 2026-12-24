import test from "node:test";
import assert from "node:assert/strict";
import {agendaTvGroups,agendaTvService,agendaTvFreshness,agendaTvTechnician,agendaTvIsCompleted} from "../lib/agenda-tv.ts";
const day="2026-12-23";
const item=(id,date,time,tech,status="Agendada",companyId="test")=>({id,date,time,tech,status,companyId,client:"Cliente"});
test("Modo TV respeita empresa, exclui canceladas, agrupa por técnico e ordena por dia/hora",()=>{
 const a=[item("1",day,"10:00","KAIO"),item("2",day,"08:00","Kaio"),item("3",day,"","Sem técnico"),item("4","2026-12-24","07:00","Kaio"),item("5",day,"08:00","Outro","Cancelada"),item("6",day,"08:00","Outro","Agendada","other"),item("7","2026-12-28","08:00","Outro"),item("8",day,"09:00","Marin","Faturada")];
 const today=agendaTvGroups(a,day,"Dia","test");
 assert.deepEqual(today.orders.map(x=>x.id),["2","8","1","3"]);
 assert.equal(today.groups.at(-1).name,"");
 assert.deepEqual(today.groups[0].list.map(x=>x.id),["2","1"]);
 const week=agendaTvGroups(a,day,"Semana","test");
 assert.deepEqual(week.groups[0].list.map(x=>x.id),["2","1","4"]);
 assert.equal(agendaTvTechnician("Não informado"),"");
 assert.equal(agendaTvIsCompleted("Faturada"),true);
});
test("TV mostra categoria de serviço e nunca endereço, telefone ou observações livres",()=>{
 assert.equal(agendaTvService({service:"Higienização, telefone 17912345678",serviceType:""}),"Higienização");
 assert.equal(agendaTvService({service:"Rua Teste 100. Cliente relata",serviceType:"Contato (17) 99123-4567"}),"Atendimento técnico");
});
test("TV sinaliza dados vencidos, offline ou sem confirmação",()=>{
 const now=Date.parse("2026-12-24T00:00:00Z");
 assert.equal(agendaTvFreshness("synced","2026-12-23T23:59:30Z",now).stale,false);
 assert.equal(agendaTvFreshness("synced","2026-12-23T23:55:00Z",now).stale,true);
 assert.equal(agendaTvFreshness("offline","2026-12-23T23:59:30Z",now).stale,true);
 assert.equal(agendaTvFreshness("pending","",now).stale,true);
 assert.equal(agendaTvFreshness("synced","2026-12-24T00:03:00Z",now).stale,true);
});
