import test from "node:test";
import assert from "node:assert/strict";
import {materialCostPreview} from "../lib/automation-material-cost-preview.ts";
const orders=[{id:"OS1",status:"Concluída"},{id:"OS2"}],products=[{id:"P1",name:"Cobre",cost:129,unitOfMeasure:"kg"},{id:"P2",cost:10}];
const movement={id:"CONSUMPTION-1",serviceOrderId:"OS1",productId:"P1",quantity:-1.5,kind:"Saída"};
test("consumo líquido usa preço atual e desconta estornos, sem misturar ordens",()=>{
 const rows=[movement,{...movement,id:"CONSUMPTION-2",quantity:0.25,kind:"Estorno"},{...movement,id:"CONSUMPTION-3",serviceOrderId:"OS2"},{...movement,id:"CONSUMPTION-4",productId:"P2",quantity:-2}];
 const before=structuredClone({orders,products,rows}),r=materialCostPreview(orders,products,rows,"OS1");
 assert.equal(r.estimatedCents,18125);assert.equal(r.rows[0].netQuantity,1.25);assert.equal(r.pricedCount,2);assert.equal(r.complete,true);assert.equal(r.historicalCost,false);assert.equal(r.persisted,false);assert.deepEqual({orders,products,rows},before);
});
test("custos ausentes, estornos excessivos, IDs duplicados e movimentos desconhecidos sinalizam cobertura parcial",()=>{
 const rows=[movement,movement,{...movement,id:"CONSUMPTION-3",productId:"P2",quantity:1,kind:"Estorno"},{...movement,id:"CONSUMPTION-4",productId:"P3"},{...movement,id:"MAN-5"},{...movement,id:"CONSUMPTION-6",productId:undefined}];
 const r=materialCostPreview(orders,products,rows,"OS1");
 assert.equal(r.estimatedCents,0);assert.equal(r.invalidMovements,2);assert.equal(r.unidentified,1);assert.equal(r.unsupported,1);assert.equal(r.unpricedCount,3);assert.equal(r.complete,false);
 assert.throws(()=>materialCostPreview([...orders,orders[0]],products,rows,"OS1"));
 assert.throws(()=>materialCostPreview(orders,products,rows,"OS3"));
});
test("estorno integral não gera custo; ausência de consumo não comprova custo zero",()=>{
 const r=materialCostPreview(orders,products,[movement,{...movement,id:"CONSUMPTION-2",quantity:1.5,kind:"Estorno"}],"OS1");
 assert.equal(r.rows[0].status,"returned");assert.equal(r.estimatedCents,0);assert.equal(r.unpricedCount,0);assert.equal(r.complete,true);
 assert.equal(materialCostPreview(orders,products,[],"OS1").complete,false);
 assert.equal(materialCostPreview(orders,[{id:"P1",cost:0}],[movement],"OS1").rows[0].status,"missing_cost");
});

test("referência histórica usa registros da retirada e não preço atual; estornos e legados exigem revisão",()=>{
 const snap={...movement,unitCostReferenceCents:10000,costReferenceSource:"catalog_at_withdrawal"};
 const rows=[snap,{...snap,id:"CONSUMPTION-2",quantity:-0.5,unitCostReferenceCents:12000}];
 const a=materialCostPreview(orders,products,rows,"OS1");
 assert.equal(a.referenceCents,21000);assert.equal(a.estimatedCents,25800);assert.equal(a.referenceComplete,true);
 const b=materialCostPreview(orders,products,[...rows,{...movement,id:"CONSUMPTION-3",quantity:0.25,kind:"Estorno"}],"OS1");
 assert.equal(b.rows[0].referenceStatus,"returns_review");assert.equal(b.referenceCents,0);assert.equal(b.referenceComplete,false);
 const c=materialCostPreview(orders,products,[...rows,{...movement,id:"CONSUMPTION-4"}],"OS1");
 assert.equal(c.rows[0].referenceStatus,"missing_reference");assert.equal(c.referenceCents,0);
});
