import test from "node:test";
import assert from "node:assert/strict";
import {inspectWorkLocatedStock,workStockLocations} from "../lib/work-located-stock.ts";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases} from "../lib/work-material-estimate.ts";
const work={id:"obra-erp-1",name:"Obra teste"},other={id:"obra-erp-2",name:"Obra teste"};
const p="prod-1",target={destinationType:"Obra",destinationId:work.id},source={sourceType:"Obra",sourceId:work.id};
const entries=[{id:"e1",productId:p,kind:"Transferência",transferQuantity:10,...target,sourceType:"Estoque central"},{id:"e2",productId:p,kind:"Saída",quantity:-3,...source},{id:"e3",productId:p,kind:"Estorno",quantity:1,...source},{id:"e4",productId:p,kind:"Transferência",transferQuantity:2,...source,destinationType:"Veículo",destinationId:"v1"},{id:"e5",productId:p,kind:"Entrada",quantity:5,destinationType:"Obra",destinationId:other.id},{id:"e6",productId:"different",kind:"Entrada",quantity:99,...target}];
test("exact destination and source ledger conserves localized balance; identical names are not merged",()=>{
 assert.deepEqual(inspectWorkLocatedStock([work,other],entries,work.id,p),{status:"recorded",balance:6,movements:4});
 assert.deepEqual(inspectWorkLocatedStock([work,other],entries,other.id,p),{status:"recorded",balance:5,movements:1});
});
test("no exact movement is not evidence of zero; exact matched movements netting to zero are",()=>{
 assert.deepEqual(inspectWorkLocatedStock([work],[],work.id,p),{status:"noEvidence",balance:null,movements:0});
 assert.deepEqual(inspectWorkLocatedStock([work],[{id:"a",productId:p,kind:"Entrada",quantity:2,...target},{id:"b",productId:p,kind:"Saída",quantity:-2,...source}],work.id,p),{status:"recorded",balance:0,movements:2});
});
test("duplicate or missing movement IDs, negative balance and name-only movement require review",()=>{
 for(const ledger of [[...entries,entries[0]],[...entries,{...entries[0],id:""}],[{id:"a",productId:p,kind:"Saída",quantity:-2,...source}], [...entries,{id:"b",productId:p,kind:"Entrada",quantity:1,destinationType:"Obra",destinationName:work.name}]]){
  const result=inspectWorkLocatedStock([work],ledger,work.id,p);assert.equal(result.status,"review");assert.equal(result.balance,null);
 }
 assert.equal(workStockLocations([work,{...work}]).length,0);
 assert.equal(inspectWorkLocatedStock([work,{...work}],entries,work.id,p).status,"unlinked");
});
test("linking location does not modify purchase forecast or composition cost",()=>{
 const initial={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true,materialCoverage:{exhaustPipe:{reserved:5,incoming:4}}};
 const linked={...initial,inventoryLocationId:work.id};
 assert.deepEqual(estimateWorkPurchases(initial,estimateWorkMaterials(initial,10)),estimateWorkPurchases(linked,estimateWorkMaterials(linked,10)));
 assert.equal(estimateWorkMaterials({...linked,inventoryLocationId:"x".repeat(101)},10).errors.length,1);
});
