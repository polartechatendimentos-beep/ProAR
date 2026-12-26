import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {buildWorkQuoteMap,workQuoteCsv} from "../lib/work-quote-map.ts";
const plan={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true,materialCoverage:{exhaustPipe:{reserved:5,incoming:4,catalogProductId:"P1"}}};
const req=(id,quantity,status="Aprovada para cotação",product="P1",unit="m")=>({id,status,items:[{material:"exhaustPipe",quantity,unit,catalogProductId:product}]});
const products=[{id:"P1",name:"TUBO",unitOfMeasure:"m",kind:"Produto",status:"Ativo"}];
const map=(records,p=plan,catalog=products,purchases=[])=>buildWorkQuoteMap(p,2,records,catalog,purchases);
test("quote map includes only approved lines and aggregates references without counting pending or cancelled",()=>{
 const result=map([req("r1",1),req("r2",1),req("r3",1,"Pendente"),req("r4",99,"Cancelada")]);
 assert.equal(result.ready,true);assert.equal(result.approved,2);assert.equal(result.pending,1);assert.equal(result.lines[0].quantity,2);assert.deepEqual(result.lines[0].references,["r1","r2"]);
 assert.match(workQuoteCsv("Obra A",result),/r1 \| r2/);
 assert.ok(!workQuoteCsv("Obra A",result).includes("r3"));
});
test("stale forecast or client supplied material blocks export, without reallocating quantities",()=>{
 const r=map([req("r1",3)],{...plan,materialCoverage:{exhaustPipe:{reserved:6,incoming:4,catalogProductId:"P1"}}});
 assert.equal(r.ready,false);assert.equal(r.lines[0].quantity,3);assert.equal(workQuoteCsv("Obra",r),null);
 assert.equal(map([req("r1",1)],{...plan,customerSuppliedMaterials:["exhaustPipe"]}).ready,false);
});
test("changed product ID or wrong units, duplicate catalog and duplicate request IDs prevent export",()=>{
 assert.equal(map([req("r1",1,"Aprovada para cotação","P2")]).ready,false);
 assert.equal(map([req("r1",1,"Aprovada para cotação","P1","kg")]).ready,false);
 assert.equal(map([req("r1",1)],plan,[...products,...products]).ready,false);
 assert.equal(map([req("r1",1),req("r1",1)]).ready,false);
 assert.equal(map([{id:"r1",status:"Aprovada para cotação",items:[null]}]).ready,false);
});
test("unreconciled linked open purchase blocks quotation; documented covered purchase permits residual",()=>{
 const linked={...plan,materialCoverage:{exhaustPipe:{...plan.materialCoverage.exhaustPipe,purchaseId:"C1",purchaseItemId:"I1"}}};
 const purchase={id:"C1",status:"Aguardando entrega",purchaseItems:[{id:"I1",productId:"P1",quantity:5,unitOfMeasure:"m"}],receiptHistory:[]};
 assert.equal(map([req("r1",1)],linked,products,[purchase]).ready,false);
 const covered={...purchase,purchaseItems:[{...purchase.purchaseItems[0],quantity:4}]};
 assert.equal(map([req("r1",1)],linked,products,[covered]).ready,true);
 assert.equal(map([req("r1",1)],linked,products,[]).ready,false);
});
test("incomplete plans or no approved items cannot be exported",()=>{
 assert.equal(map([req("r1",1)],{...plan,quantitiesConfirmed:false}).ready,false);
 assert.equal(map([req("r1",1,"Pendente")]).ready,false);
});
test("spreadsheet text cells escape quotes and neutralize formulas",()=>{
 const result=map([req("r1",1)],plan,[{...products[0],name:'=HYPERLINK("x")'}]);
 const csv=workQuoteCsv("+Obra",result);
 assert.ok(csv.includes('"\'+Obra"'));assert.ok(csv.includes('"\'=HYPERLINK(""x"")"'));
});
