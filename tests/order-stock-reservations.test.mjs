import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalState,applyOperationalCommand} from "../lib/operational-ledger.ts";
import {projectOrderStockReservations,reservationLocationBalance} from "../lib/order-stock-reservations.ts";
const actor={username:"audit",can:()=>true};
const now="2027-01-01T12:00:00Z";
const product={id:"P",name:"Cobre",stockCurrent:10,unitOfMeasure:"m"};
const state=()=>({customers:[],serviceOrders:[],moduleRecords:{Produtos:[product],Serviços:[{id:"S",name:"Instalação",technicalSheet:[{productId:"P",quantityPerUnit:2}]}]}});
const add=(s,order)=>prepareOperationalState(s,{...structuredClone(s),serviceOrders:[...s.serviceOrders,order]},actor,now);
const order=(id,quantity=3,extra={})=>({id,status:"Agendada",catalogItems:[{id:"P",kind:"Produto",quantity}],...extra});
const view=s=>projectOrderStockReservations(s.serviceOrders,s.moduleRecords.Produtos,s.moduleRecords.Serviços,s.moduleRecords["Livro de estoque"]);
const cmd=(s,action,data)=>applyOperationalCommand(s,{action,data,idempotencyKey:crypto.randomUUID()},actor,now).state;
test("reserva por OS não baixa saldo, soma linhas e bloqueia dupla alocação",()=>{
 const s=add(state(),order("OS1",6));assert.equal(s.moduleRecords.Produtos[0].stockCurrent,10);
 assert.equal(view(s).rows[0].reserved,6);assert.equal(view(s).rows[0].available,4);
 assert.throws(()=>add(s,order("OS2",5)),e=>e.code==="OS_STOCK_RESERVATION_CONFLICT");
 const saved=add(s,order("OS2",4));assert.equal(view(saved).rows[0].available,0);
});
test("expande ficha técnica congelada e libera reserva cancelada sem movimento",()=>{
 const s=add(state(),order("OS1",1,{catalogItems:[{id:"S",kind:"Serviço",quantity:3}]}));
 assert.equal(view(s).rows[0].reserved,6);
 const next=structuredClone(s);next.serviceOrders[0].status="Cancelada";next.serviceOrders[0].changeReason="Cancelamento";
 const canceled=prepareOperationalState(s,next,actor,now);assert.equal(view(canceled).rows.length,0);assert.equal(canceled.moduleRecords.Produtos[0].stockCurrent,10);
});
test("baixa ao concluir usa consumo confirmado; reabertura não reserva o que já foi baixado",()=>{
 const s=add(state(),order("OS1",1,{catalogItems:[{id:"S",kind:"Serviço",quantity:3}]}));
 const next=structuredClone(s);next.serviceOrders[0].status="Concluída";next.serviceOrders[0].catalogItems[0].materialsConfirmed=true;next.serviceOrders[0].catalogItems[0].actualMaterials=[{productId:"P",quantity:5}];
 const closed=prepareOperationalState(s,next,actor,now);assert.equal(closed.moduleRecords.Produtos[0].stockCurrent,5);assert.equal(view(closed).rows.length,0);
 const reopened=structuredClone(closed);reopened.serviceOrders[0].status="Agendada";
 const saved=prepareOperationalState(closed,reopened,actor,now);assert.equal(view(saved).rows.length,0);assert.equal(saved.moduleRecords.Produtos[0].stockCurrent,5);
});
test("veículo usa apenas seu próprio saldo e transferência protege reserva do central",()=>{
 const boot=prepareOperationalState(state(),state(),actor,now);
 assert.throws(()=>add(boot,order("OS1",1,{vehicleId:"V1"})),e=>e.code==="OS_STOCK_RESERVATION_CONFLICT");
 const moved=cmd(boot,"stock-transfer",{productId:"P",quantity:4,sourceType:"Estoque central",destinationType:"Veículo",destinationId:"V1",reason:"Separação"});
 const v=add(moved,order("OS1",4,{vehicleId:"V1"}));assert.equal(view(v).rows[0].type,"Veículo");assert.equal(view(v).rows[0].available,0);
 const c=add(v,order("OS2",5));assert.throws(()=>cmd(c,"stock-transfer",{productId:"P",quantity:2,sourceType:"Estoque central",destinationType:"Veículo",destinationId:"V2",reason:"Transferência"}),e=>e.code==="OS_STOCK_RESERVATION_CONFLICT");
});
test("rascunho e OS aberta não reservam; saldo desconhecido não vira zero",()=>{
 const s=add(add(state(),order("OS1",20,{status:"Rascunho"})),order("OS2",20,{status:"Aberta"}));
 assert.equal(view(s).rows.length,0);
 assert.equal(reservationLocationBalance([],"P","Veículo","V1"),null);
});
test("déficit legado não impede salvamento sem piora",()=>{
 const s=state();s.serviceOrders=[order("OS1",11)];
 const saved=prepareOperationalState(s,structuredClone(s),actor,now);
 assert.equal(view(saved).rows[0].available,-1);
 assert.throws(()=>add(saved,order("OS2",1)),e=>e.code==="OS_STOCK_RESERVATION_CONFLICT");
});
test("consumo maior que a própria reserva não utiliza material reservado por outra OS",()=>{
 const first=add(state(),order("OS1",5));const second=add(first,order("OS2",5));
 const next=structuredClone(second);next.serviceOrders[0].status="Concluída";next.serviceOrders[0].catalogItems[0].quantity=6;
 assert.throws(()=>prepareOperationalState(second,next,actor,now),e=>e.code==="OS_STOCK_RESERVATION_CONFLICT");
});
test("reposição parcial de localização anteriormente sem evidência pode reduzir déficit legado",()=>{
 const s=state();s.serviceOrders=[order("OS1",4,{vehicleId:"V1"})];
 const saved=prepareOperationalState(s,structuredClone(s),actor,now);
 const moved=cmd(saved,"stock-transfer",{productId:"P",quantity:2,sourceType:"Estoque central",destinationType:"Veículo",destinationId:"V1",reason:"Reposição"});
 assert.equal(view(moved).rows[0].available,-2);
});
