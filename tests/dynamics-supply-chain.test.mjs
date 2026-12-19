import test from "node:test";
import assert from "node:assert/strict";
import {convertStockMassLength} from "../lib/inventory-unit-conversion.ts";
import {predictivePurchaseList} from "../lib/predictive-stock-derivation.ts";
import {idleStock,stockConsumptionValuation} from "../lib/stock-analytics.ts";

test("conversão usa fator explícito, vírgula decimal e arredonda sem zerar item",()=>{
 assert.deepEqual(convertStockMassLength("kg-to-m","1,5","0,15"),{ok:true,value:10,unit:"m"});
 assert.deepEqual(convertStockMassLength("m-to-kg","1,2345","0,15"),{ok:true,value:0.185,unit:"kg"});
 for(const factor of [null,"",0,"-10","1e2","2,5 kg",Infinity])assert.equal(convertStockMassLength("kg-to-m",1,factor).ok,false);
 assert.equal(convertStockMassLength("m-to-kg",0.000001,0.1).ok,false);
});

test("prazo de compra limita compromissos futuros e ajusta consumo no radar",()=>{
 const products=[{id:"P",stockCurrent:16,stockMin:10,stockReserved:1}];
 const orders=[{date:"2026-12-22",catalogItems:[{id:"line",productId:"P",quantity:3}]},{date:"2027-01-20",catalogItems:[{id:"P",quantity:4}]},{catalogItems:[{id:"P",quantity:2}]}];
 const book=[{productId:"P",quantity:-90,date:"2026-11-01"},{productId:"P",quantity:-9,date:"2026-12-16",movementType:"Transferência"}];
 const now=new Date("2026-12-18T12:00:00Z");
 assert.equal(predictivePurchaseList(products,orders,[],book,now,7)[0].suggestedPurchase,7);
 assert.equal(predictivePurchaseList(products,orders,[],book,now,35)[0].suggestedPurchase,39);
 assert.deepEqual(predictivePurchaseList(products,orders,[],book,now,0),[]);
});

test("ABC distingue custo de saída gravado, custo atual estimado e ausência de custo",()=>{
 const now=new Date("2026-12-18T12:00:00Z");
 const products=[{id:"P",cost:6,stockCurrent:5},{id:"Q",stockCurrent:2},{id:"R",cost:-20,stockCurrent:3}];
 const entry={date:"2026-12-01",quantity:-2};
 const book=[{...entry,productId:"P",unitCostReferenceCents:400,costReferenceSource:"catalog_at_withdrawal"},{...entry,productId:"P"},{...entry,productId:"Q"},{...entry,productId:"R",date:"2027-01-01"}];
 const report=stockConsumptionValuation(products,book,now);
 assert.deepEqual(report.rows.map(row=>[row.id,row.value]),[["P",20]]);
 assert.equal(report.estimatedMovements,1);
 assert.equal(report.unpricedMovements,1);
 assert.deepEqual(idleStock(products,book,now).map(row=>[row.id,row.value]),[["R",null]]);
});
