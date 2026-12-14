import test from "node:test";
import assert from "node:assert/strict";
import {mobileStockInventory} from "../lib/automation-mobile-stock.ts";
const products=[{id:"P",name:"Cobre",unitOfMeasure:"m"}];
const transfer={id:"M1",productId:"P",kind:"Transferência",quantity:0,transferQuantity:10,sourceType:"Estoque central",destinationType:"Veículo",destinationId:"V1"};
test("transferências, consumo e estorno preservam saldo por local em milésimos",()=>{
 const moves=[transfer,{...transfer,id:"M2",sourceType:"Veículo",sourceId:"V1",destinationType:"Técnico",destinationId:"T1",transferQuantity:3.125},{id:"M3",productId:"P",kind:"Saída",sourceType:"Veículo",sourceId:"V1",quantity:-2.5},{id:"M4",productId:"P",kind:"Estorno",sourceType:"Veículo",sourceId:"V1",quantity:.125}];
 const before=structuredClone(moves),r=mobileStockInventory(products,moves,"",1);
 assert.equal(r.rows.find(x=>x.location.id==="V1").quantity,4.5);assert.equal(r.rows.find(x=>x.location.id==="T1").quantity,3.125);assert.equal(r.complete,true);assert.equal(r.persisted,false);assert.deepEqual(moves,before);
});
test("movimentos duplicados, localização ausente e valores inconsistentes são sinalizados",()=>{
 const moves=[transfer,transfer,{id:"M2",productId:"P",kind:"Entrada",quantity:10},{id:"M3",productId:"P",kind:"Saída",sourceType:"Veículo",sourceId:"V1",quantity:1},{id:"M4",productId:"P",kind:"Saída",sourceType:"Veículo",sourceId:"V1",quantity:-1}];
 const r=mobileStockInventory(products,moves,"",1);assert.equal(r.excluded,3);assert.equal(r.unlocated,1);assert.equal(r.negative,1);assert.equal(r.complete,false);
});
test("nomes sem ID não comprovam custódia; busca e página não alteram totais",()=>{
 const r=mobileStockInventory(products,[{...transfer,destinationId:"",destinationName:"Van"}],"van",1);
 assert.equal(r.identityReview,1);assert.equal(r.matching,1);assert.equal(r.complete,false);
 assert.equal(mobileStockInventory(products,[transfer],"outro",1).total,1);
});
