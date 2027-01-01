import test from "node:test";
import assert from "node:assert/strict";
import {annualMaintenanceVisit} from "../lib/private-maintenance-visit-display.ts";
import {orderStatusOptions,preserveWorkspaceAmounts} from "../lib/order-workspace-state.ts";
import {mobileFieldOrders} from "../lib/mobile-field.ts";
import {filterAgendaOrders} from "../lib/agenda-calendar.ts";
const visit={id:"#OS-123",client:"CLIENTE TESTE",privateMaintenancePlanId:"MAN-TEST",privateMaintenanceActivationId:"ACT-1",privateMaintenanceDraftId:"DRAFT-1",privateMaintenanceVisitKey:"VISIT-1",privateMaintenanceTargetDate:"2027-01-31",noCharge:true,total:0,status:"Rascunho",date:"",time:"",tech:"",catalogItems:[]};
test("data-alvo planejada distinta de agendamento e condição anual só em vínculo completo",()=>{
 assert.deepEqual(annualMaintenanceVisit(visit),{targetDate:"2027-01-31",targetLabel:"31/01/2027",label:"Inclusa no plano anual"});
 for(const patch of [{privateMaintenanceDraftId:""},{privateMaintenanceTargetDate:"2027-02-31"},{noCharge:false},{total:100}])assert.equal(annualMaintenanceVisit({...visit,...patch}),null);
 assert.equal(annualMaintenanceVisit({noCharge:true,total:0}),null);
 assert.deepEqual(orderStatusOptions("Rascunho",visit),["Rascunho","Agendada","Cancelada"]);
 assert.ok(orderStatusOptions("Agendada",{...visit,status:"Agendada"}).includes("Concluída"));
});
test("edição de consumo não lança preço avulso e conserva vínculo; técnico recebe apenas marcador",()=>{
 const draft={...visit,catalogItems:[{id:"P",kind:"Produto",quantity:2,price:30}]};
 const saved=preserveWorkspaceAmounts(visit,draft,{servicesTotal:30,productsTotal:60,total:90,discount:0});
 assert.equal(saved.total,0);assert.equal(saved.productsTotal,0);assert.equal(saved.servicesTotal,0);assert.deepEqual(saved.catalogItems,draft.catalogItems);
 assert.equal(saved.privateMaintenanceVisitKey,visit.privateMaintenanceVisitKey);
 const proj=mobileFieldOrders([{...saved,tech:"Kaio",employeeId:"TEC",status:"Agendada"}],{role:"Técnico",username:"kaio",employeeId:"TEC"});
 assert.equal(proj[0].annualMaintenanceIncluded,true);assert.equal(proj[0].billing.scope,"no-charge");assert.equal(proj[0].billing.registeredAmount,null);assert.equal(proj[0].privateMaintenancePlanId,undefined);
 const generic=mobileFieldOrders([{id:"GRATIS",noCharge:true,total:0,tech:"Kaio",status:"Agendada"}],{role:"Técnico",username:"kaio"});
 assert.equal(generic[0].annualMaintenanceIncluded,undefined);
});

test("agenda não converte data-alvo nem data provisória de rascunho em visita confirmada",()=>{
 const input={status:"Todas",tech:"",query:"",today:"2027-01-01",overdueOnly:false};
 assert.equal(filterAgendaOrders([{...visit,date:"2027-01-31"}],input).length,0);
 assert.equal(filterAgendaOrders([{...visit,status:"Agendada",date:"2027-01-31",time:"10:00",tech:"Kaio"}],input).length,1);
});
