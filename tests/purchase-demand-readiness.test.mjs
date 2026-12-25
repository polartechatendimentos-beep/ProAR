import test from "node:test";import assert from "node:assert/strict";
import {procurementReadiness} from "../lib/purchase-demand-readiness.ts";
const today="2026-12-24";
const product={id:"P",name:"Cobre",kind:"Produto",unitOfMeasure:"kg",stockCurrent:6,stockMin:2,stockReserved:3};
const service={id:"S",kind:"Serviço",name:"Instalação",technicalSheet:[{productId:"P",quantityPerUnit:99}]};
const os={id:"OS-1",status:"Agendada",date:"2026-12-28",catalogItems:[{id:"S",kind:"Serviço",quantity:4,technicalSheetSnapshot:[{productId:"P",quantityPerUnit:2}]}]};
const calc=(orders=[],works=[],purchases=[],ledger=[],products=[product],services=[service],days=30)=>procurementReadiness(products,services,orders,works,purchases,ledger,today,days);
test("OS uses frozen composition and subtracts only linked stock withdrawal; reservations overlap displayed as interval",()=>{
 const r=calc([os],[{id:"OB-1",status:"Em andamento",items:[{productId:"P",quantity:3}]}],[],[{id:"OS-STOCK-1",productId:"P",serviceOrderId:"OS-1",quantity:-2}]);
 const row=r.rows[0];assert.equal(row.os,6);assert.equal(row.work,3);assert.equal(row.lower,2);assert.equal(row.upper,5);assert.equal(row.estimated,false);assert.equal(row.firstDue,"2026-12-28");
});
test("partial purchase receipt only counts outstanding amount; forecast arrivals before first need are not physical stock",()=>{
 const purchase={id:"COMPRA-1",status:"Recebida parcialmente",date:"2026-12-27",purchaseItems:[{id:"L1",productId:"P",quantity:10}],receiptHistory:[{id:"REC-1",items:[{itemId:"L1",productId:"P",quantity:4}]}]};
 let r=calc([os],[],[purchase]);assert.equal(r.rows[0].ordered,6);assert.equal(r.rows[0].arriving,6);assert.equal(r.rows[0].stock,6);assert.equal(r.rows[0].upper,7);assert.equal(r.rows[0].afterArrivals,1);
 r=calc([os],[],[{...purchase,date:"2026-12-29"},{...purchase,id:"PENDING",status:"Rascunho"},{...purchase,id:"LATE",status:"Aprovada"}]);assert.equal(r.rows[0].ordered,6);assert.equal(r.rows[0].arriving,0);
});
test("does not infer date, invalid links, duplicate records, or missing service composition",()=>{
 const orders=[{...os,id:"A",date:"",catalogItems:[{id:"P",kind:"Produto",quantity:2}]},{...os,id:"B",date:"2026-12-30",catalogItems:[{id:"missing",kind:"Produto",quantity:100}]},{...os,id:"C",date:"2027-02-01"}, {...os,id:"X"},{...os,id:"X"}, {...os,id:"D",status:"Concluída"}, {...os,id:"E",catalogItems:[{id:"UNKNOWN",kind:"Serviço",quantity:1}]}];
 const r=calc(orders);assert.equal(r.rows[0].os,0);assert.equal(r.rows[0].undated,2);assert.equal(r.coverage.ordersOutside,1);assert.equal(r.coverage.ordersUndated,1);assert.equal(r.coverage.ordersIncomplete,4);
});
test("unknown stock is not a zero balance, and malformed or unapproved purchase cannot offset shortage",()=>{
 const bad={id:"C",status:"Recebida parcialmente",date:"2026-12-25",purchaseItems:[{id:"L",productId:"P",quantity:5}],receiptHistory:[{id:"R",items:[{itemId:"L",productId:"P",quantity:6}]}]};
 const r=calc([os],[],[bad,{...bad,id:"N",approvalRequired:true,approvalStatus:"Pendente",receiptHistory:[]}],[],[{...product,stockCurrent:undefined,stockMin:undefined,stockReserved:undefined}]);
 assert.equal(r.rows[0].stock,null);assert.equal(r.rows[0].upper,null);assert.equal(r.rows[0].ordered,0);assert.equal(r.coverage.purchasesIncomplete,2);assert.equal(r.rows[0].issue,true);
});
test("actual confirmed quantities outrank technical sheet and duplicate ledger rows prevent an invented deficit",()=>{
 const actual={...os,catalogItems:[{id:"S",kind:"Serviço",quantity:1,materialsConfirmed:true,actualMaterials:[{productId:"P",quantity:1}]}]};
 assert.equal(calc([actual]).rows[0].os,1);
 const move={id:"CONSUMPTION-1",serviceOrderId:"OS-1",productId:"P",quantity:-1};
 const r=calc([actual],[],[],[move,move]);assert.equal(r.rows[0].os,0);assert.equal(r.coverage.ordersIncomplete,1);
 const current={...os,catalogItems:[{id:"S",kind:"Serviço",quantity:1}]};
 assert.equal(calc([current]).rows[0].estimated,true);
});
