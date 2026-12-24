import test from "node:test";import assert from "node:assert/strict";
import {technicianProfitability} from "../lib/technician-profitability.ts";
const employees=[{id:"A",name:"Carlos",status:"Inativo"},{id:"B",name:"Carlos",status:"Ativo"}];
const base={id:"1",employeeId:"A",techId:"A",tech:"Carlos",status:"Concluída",date:"2026-12-20",total:200,materialCost:20,laborCost:50,travelCost:10,otherCosts:0,commission:0,estimatedDurationMinutes:60,checkInAt:"2026-12-20T09:00:00Z",checkOutAt:"2026-12-20T10:30:00Z"};
const calc=(orders,from="",to="",people=employees,entries=[])=>technicianProfitability(orders,people,[],[],entries,from,to);
test("attributes completed OS by unique employee id, not display name, and retains historical inactive employees",()=>{
 const r=calc([base,{...base,id:"2",employeeId:"B",techId:undefined,total:50},{...base,id:"3",employeeId:undefined,techId:undefined},{...base,id:"4",techId:"B"},{...base,id:"5",employeeId:"unknown",techId:"unknown"},{...base,id:"6",status:"Agendada"},{...base,id:"7",status:"Serviço concluído"},{...base,id:"8",status:"Não concluída"}]);
 assert.equal(r.eligible,5);assert.equal(r.unlinked,1);assert.equal(r.ambiguous,2);assert.equal(r.groups.length,2);
 const a=r.groups.find(g=>g.id==="A"),b=r.groups.find(g=>g.id==="B");assert.equal(a.result,120);assert.equal(b.result,-30);assert.equal(b.negativeOrders,1);assert.equal(a.varianceMinutes,30);
});
test("partial cost coverage never treats missing labor or travel as zero profit",()=>{
 const r=calc([base,{...base,id:"2",laborCost:undefined,travelCost:undefined,checkOutAt:undefined},{...base,id:"3",total:0,noCharge:true}]).groups[0];
 assert.equal(r.count,3);assert.equal(r.complete,2);assert.equal(r.revenue,200);assert.equal(r.cost,160);assert.equal(r.result,40);assert.equal(r.travelCount,2);assert.equal(r.travel,20);assert.equal(r.timeCount,2);
});
test("reject duplicate order/employee records, conflicting IDs, invalid dates and noncomparable timestamps",()=>{
 const r=calc([base,{...base,id:"1",date:"2026-12-01"},{...base,id:"2",checkOutAt:"2026-12-20T08:00:00Z"},{...base,id:"3",date:"2026-02-30"},{...base,id:"4",estimatedDurationMinutes:0}], "2026-12-20","2026-12-20");
 assert.equal(r.invalidOrders,1);assert.equal(r.undated,1);assert.equal(r.groups[0].count,2);assert.equal(r.groups[0].timeCount,0);
 assert.equal(calc([base],"2026-12-21","2026-12-20").invalidRange,true);
 assert.equal(calc([base],"","",[...employees,employees[0]]).ambiguous,1);
});
test("actual cost revisions respected; travel-only evidence marked separately from complete profitability",()=>{
 const entry={id:"OCOST-1",serviceOrderId:"1",supersedesId:null,materialMode:"manual",amounts:{materialCost:25,laborCost:null,travelCost:30,otherCosts:0,commission:0},reason:"Revisão de custos",createdAt:"2026-12-20T12:00:00Z",status:"Ativo"};
 const g=calc([base],"","",employees,[entry]).groups[0];assert.equal(g.complete,0);assert.equal(g.travel,30);assert.equal(g.travelCount,1);assert.equal(g.margin,null);
});
