import test from "node:test";
import assert from "node:assert/strict";
import {workSourceProducts,workSourcePurchaseItems,inspectWorkPurchaseSource} from "../lib/work-purchase-source.ts";
import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases,transferIncomingToReserved} from "../lib/work-material-estimate.ts";
const product={id:"prod-1",name:"CABO PP",kind:"Produto",unitOfMeasure:"m",stockCurrent:12,status:"Ativo"};
const item={id:"item-1",productId:product.id,quantity:10,unitOfMeasure:"m",kind:"Produto"};
const purchase={id:"oc-1",status:"Recebida parcialmente",approvalRequired:true,approvalStatus:"Aprovado",purchaseItems:[item],receiptHistory:[{id:"rc-1",items:[{itemId:item.id,productId:product.id,quantity:4}]}]};
const entry={reserved:5,incoming:4,catalogProductId:product.id,purchaseId:purchase.id,purchaseItemId:item.id};
test("exact ID, compatible unit and partial receipt document known purchase remaining",()=>{
 const result=inspectWorkPurchaseSource([product],[purchase],"pp",entry);
 assert.equal(result.ok,true);assert.equal(result.stock,12);assert.equal(result.order.ordered,10);assert.equal(result.order.received,4);assert.equal(result.order.remaining,6);
});
test("similar names, ambiguous IDs, services and incompatible units never imply a product link",()=>{
 assert.equal(workSourceProducts([{...product,unitOfMeasure:"kg"}],"pp").length,0);
 assert.equal(workSourceProducts([product,{...product}],"pp").length,0);
 assert.equal(workSourceProducts([{...product,kind:"Serviço"}],"pp").length,0);
 assert.equal(inspectWorkPurchaseSource([{...product,id:"other"}],[purchase],"pp",entry).ok,false);
 assert.equal(workSourcePurchaseItems([purchase,{...purchase}],product.id).length,0);
 assert.equal(inspectWorkPurchaseSource([product],[{...purchase,purchaseItems:[{...item,productId:"other"}]}],"pp",entry).ok,false);
});
test("missing units, duplicated receipts, over-receipt and unapproved or closed orders do not yield usable remaining quantities",()=>{
 for(const record of [{...purchase,purchaseItems:[{...item,unitOfMeasure:undefined}]},{...purchase,receiptHistory:[purchase.receiptHistory[0],purchase.receiptHistory[0]]},{...purchase,receiptHistory:[{id:"r",items:[{itemId:item.id,productId:product.id,quantity:11}]}]},{...purchase,approvalStatus:"Pendente"},{...purchase,status:"Cancelada"},{...purchase,status:"Recebida"}]){
  const result=inspectWorkPurchaseSource([product],[record],"pp",entry);
  assert.equal(result.ok,true);assert.equal(result.order.remaining,null);
 }
});
test("source references do not change manual coverage, and survive simulated receipt transfer",()=>{
 const plan={...emptyWorkMaterialPlanning(),remainingFridgeHouses:1,copperQuarterKgPerMeter:.15,copperThreeEighthKgPerMeter:.203,ppPriceMeter:7.5,environments:[{id:"a",name:"Sala",copperMeters:10}],materialCoverage:{pp:entry}};
 const without={...plan,materialCoverage:{pp:{reserved:5,incoming:4}}};
 assert.deepEqual(estimateWorkPurchases(plan,estimateWorkMaterials(plan,10)),estimateWorkPurchases(without,estimateWorkMaterials(without,10)));
 const updated=transferIncomingToReserved(plan,"pp",2);
 assert.deepEqual(updated.materialCoverage.pp,{...entry,reserved:7,incoming:2});
});
test("server validates complete structured references but does not assert actual allocation",()=>{
 const plan={...emptyWorkMaterialPlanning(),materialCoverage:{pp:entry}};
 assert.equal(estimateWorkMaterials(plan,10).errors.length,0);
 for(const patch of [{purchaseItemId:""},{catalogProductId:""},{purchaseItemId:"x".repeat(101)}]){
  assert.ok(estimateWorkMaterials({...plan,materialCoverage:{pp:{...entry,...patch}}},10).errors.some(x=>x.includes("vínculo")));
 }
});
