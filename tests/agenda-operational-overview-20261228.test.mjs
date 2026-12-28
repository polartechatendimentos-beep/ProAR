import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {quickCustomer,dailyTeamSchedule,agendaConfirmation,agendaMinuteLabel} from "../lib/agenda-operational-overview.ts";
const day="2026-12-28",company="empresa",customers=[{id:"c1",name:"Cliente A",phone:"17999999999",address:"Rua A, 10",city:"Mirassol",state:"SP",companyId:company},{id:"c2",name:"Cliente A",phone:"17988888888",companyId:company}];
const order=(id,over={})=>({id,companyId:company,customerId:"c1",client:"Cliente A",unit:"",service:"Instalação",tech:"Kaio",employeeId:"t1",date:day,time:"08:00",address:"Rua A, 10",status:"Agendada",tone:"",estimatedDurationMinutes:60,...over});
const staff=[{id:"t1",name:"Kaio",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00",employeeAbsences:[]}];
test("ficha consulta somente OS e equipamento vinculados ao ID exato",()=>{
 const current=order("1",{equipmentId:"e1"}),orders=[current,order("2",{equipmentIds:["e1","e2"]}),order("3",{status:"Concluída",equipmentId:"e2"}),order("4",{customerId:"c2"}),order("5",{companyId:"outra"}),order("6",{status:"Cancelada"})];
 const view=quickCustomer(company,current,customers,orders,true);
 assert.equal(view.name,"Cliente A");assert.equal(view.phone,"17999999999");
 assert.deepEqual(view.active.map(x=>x.id),["2"]);assert.deepEqual(view.history.map(x=>x.id),["3"]);assert.equal(view.equipmentCount,2);
 assert.equal(quickCustomer(company,current,customers,orders,false).phone,"");
 assert.equal(quickCustomer(company,{...current,customerId:undefined},customers,orders,true),null);
 assert.equal(quickCustomer(company,current,[...customers,customers[0]],orders,true),null);
 assert.equal(quickCustomer(company,current,customers,[...orders,current],true),null);
 assert.equal(quickCustomer(company,{...current,companyId:"outra"},customers,orders,true),null);
});
test("intervalos consideram jornada e OS autorizadas, sem excluir as que não aparecem nos filtros",()=>{
 const rows=[order("1"),order("2",{time:"10:00",estimatedDurationMinutes:120}),order("3",{status:"Cancelada",time:"14:00"}),order("4",{status:"Concluída",time:"13:00"})];
 const [member]=dailyTeamSchedule(company,day,staff,rows,customers,true);
 assert.deepEqual(member.entries.map(x=>x.order.id),["1","2"]);
 assert.deepEqual(member.gaps,[{from:540,to:600},{from:720,to:1020}]);
 assert.equal(member.entries[0].region,"Mirassol / SP");assert.equal(agendaMinuteLabel(540),"09:00");
 assert.equal(dailyTeamSchedule(company,day,staff,rows,[...customers,customers[0]],true)[0].entries[0].region,"Região não confirmada");
});
test("intervalos não são sugeridos offline, com ausência, conflito, dados incompletos ou identidade ambígua",()=>{
 const rows=[order("1")];const read=(team=staff,orders=rows,synced=true,date=day)=>dailyTeamSchedule(company,date,team,orders,customers,synced);
 assert.deepEqual(read(staff,rows,false)[0].gaps,[]);
 assert.deepEqual(read([{...staff[0],employeeAbsences:[{from:day,to:day}]}])[0].gaps,[]);
 assert.deepEqual(read([{...staff[0],workdayStart:undefined}])[0].gaps,[]);
 assert.deepEqual(read(staff,[...rows,order("2",{time:"08:30"})])[0].gaps,[]);
 assert.equal(read(staff,[...rows,order("2",{time:"08:30"})])[0].conflict,true);
 assert.deepEqual(read(staff,[order("1",{estimatedDurationMinutes:undefined})])[0].gaps,[]);
 assert.deepEqual(read(staff,[order("1",{employeeId:"outro"})])[0].gaps,[]);
 assert.deepEqual(read(staff,[order("1",{date:""})])[0].gaps,[]);
 assert.deepEqual(read(staff,[],true,"2027-01-02")[0].gaps,[]);
 assert.deepEqual(read([...staff,{...staff[0],id:"t2"}]),[]);
 assert.deepEqual(read(staff,[order("1",{companyId:"outra"})]),[]);
});
test("confirmação não é deduzida de mensagens genéricas ou de status Agendada",()=>{
 assert.equal(agendaConfirmation(order("1")).label,"Sem confirmação registrada");
 assert.equal(agendaConfirmation(order("1",{appointmentConfirmation:"Confirmada"})).label,"Confirmada");
 assert.equal(agendaConfirmation(order("1",{appointmentConfirmation:"Reagendamento solicitado"})).label,"Reagendamento solicitado");
 assert.equal(agendaConfirmation(order("1",{appointmentConfirmation:"Não confirmada"})).label,"Sem confirmação registrada");
});
test("ficha e consulta de equipe são opcionais, não gravam nem notificam",()=>{
 const view=readFileSync(new URL("../components/OperationalAgenda.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../components/OperationalAgenda.module.css",import.meta.url),"utf8");
 assert.match(view,/customerDialog\.current\?\.showModal\(\)/);
 assert.match(view,/quickCustomer\(companyId,selectedCustomerOrder,customers,orders,canContact\)/);
 assert.match(view,/dailyTeamSchedule\(companyId,day,technicianProfiles,orders,customers,tvDataStatus==="synced"\)/);
 assert.match(view,/Intervalos sem OS registrada/);
 assert.match(view,/Não há técnico ativo com identidade confirmada/);
 assert.match(css,/\.customerDialog\{box-sizing:border-box;width:min\(96%,520px\)/);
 assert.match(css,/\.teamOverview :is\(button,summary\):focus-visible/);
});