import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {workCompositionPurchaseForecast} from "../lib/work-composition-purchase-forecast.ts";
import {mutateWorkRequisition} from "../lib/work-material-requisition.ts";
import {buildWorkQuoteMap} from "../lib/work-quote-map.ts";
const item=(id,productId,qty,extra={})=>({id,productId,quantityPerHouse:qty,unit:"m",customerSupplied:false,optional:false,...extra});
const stages=[{stageId:"frigorigena",items:[item("x","P",2)]},{stageId:"tubulacao",items:[item("y","P",1)]}];
const plan={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,inventoryLocationId:"loc",stageCompositions:stages,remainingFridgeHouses:3,environments:[{id:"room",name:"Quarto",copperMeters:5}],copperQuarterKgPerMeter:.15,copperThreeEighthKgPerMeter:.2,materialCoverage:{pp:{reserved:2,incoming:4,catalogProductId:"P"}}};
const project={id:"w",blocks:[{block:"A",houses:3}],materialPlanning:plan};
const house=(n,status)=>({id:"A-0"+n,block:"A",lot:n,status});
const map={houses:[house(1,"INÍCIO DE OBRA"),house(2,"AG. FRIGORÍGENA"),house(3,"AG. ACABAMENTO")]};
const products=[{id:"P",name:"CABO",kind:"Produto",unitOfMeasure:"m",status:"Ativo",cost:10},{id:"T",name:"TAMPA",kind:"Produto",unitOfMeasure:"UN",status:"Ativo",cost:20}],works=[{id:"loc",name:"Obra"}];
const ledger=[{id:"in",productId:"P",quantity:5,kind:"Entrada",destinationType:"Obra",destinationId:"loc"},{id:"out",productId:"P",quantity:-1,kind:"Saída",destinationType:"Obra",destinationId:"loc",workProjectId:"w",workUnitId:"A-03",workStageId:"frigorigena",workStageWithdrawalKey:"posted"},{id:"cover",productId:"T",quantity:1,kind:"Entrada",destinationType:"Obra",destinationId:"loc"}];
const run=(p=project,m=map,l=ledger,catalog=products)=>workCompositionPurchaseForecast(p,m,catalog,works,l,true);
test("same product across two configured stages is grouped and local balance subtracted once; standard rows replaced",()=>{
 const r=run();assert.equal(r.rows.length,1);const line=r.rows[0];
 assert.equal(line.required,7);assert.deepEqual(line.stages,{frigorigena:4,tubulacao:3});assert.equal(line.balance,4);assert.equal(line.shortage,3);assert.equal(line.cost,30);
 assert.equal(line.legacyReserved,0);assert.equal(line.legacyIncoming,0);assert.equal(r.complete,true);assert.equal(r.total,30);
});
test("unknown or ambiguous house status and unposted earlier stage prohibit reliable shortage",()=>{
 let r=run(project,{houses:map.houses.slice(0,2)});assert.equal(r.unknownHouses,1);assert.equal(r.rows[0].shortage,null);
 r=run(project,{houses:[...map.houses,map.houses[0]]});assert.equal(r.unknownHouses,1);assert.equal(r.rows[0].shortage,null);
 r=run(project,map,ledger.filter(x=>x.id!=="out"));assert.equal(r.rows[0].pastUnposted,1);assert.equal(r.rows[0].shortage,null);
});
test("optional per-house choices and material supplied by customer do not invent demand",()=>{
 const p={...project,materialPlanning:{...plan,stageCompositions:[...stages,{stageId:"tampa",items:[{id:"cover",productId:"T",unit:"un.",quantityPerHouse:1,optional:true,customerSupplied:false,overrides:{"A-01":0,"A-02":1}},item("customer","P",3,{customerSupplied:true})]}]}};
 const r=run(p),cover=r.rows.find(x=>x.productId==="T");assert.equal(cover.required,1);assert.equal(cover.unresolved,1);assert.equal(cover.shortage,null);assert.equal(r.optionalPending,1);assert.equal(r.suppliedOccurrences,3);
 assert.equal(r.rows.find(x=>x.productId==="P").required,7);
});
test("missing stock evidence is not zero, linked product and unit must be exact",()=>{
 assert.equal(run(project,map,ledger.filter(x=>x.productId!=="P")).rows[0].shortage,null);
 const r=run(project,map,ledger,[...products,{...products[0]}]);assert.ok(r.rows.every(x=>x.shortage===null));
});
test("unconfigured legacy stage joins exact custom product without double subtracting manual coverage",()=>{
 const p={...project,materialPlanning:{...plan,stageCompositions:[stages[0]],remainingExhaustPipeHouses:1,exhaustPipeMetersPerHouse:3,exhaustPipePriceMeter:2,materialCoverage:{...plan.materialCoverage,exhaustPipe:{reserved:1,incoming:2,catalogProductId:"P"}}}};
 const r=run(p),line=r.rows.find(x=>x.productId==="P");assert.equal(line.required,7);assert.equal(line.legacyIncoming,2);assert.equal(line.legacyReserved,1);assert.equal(line.shortage,3);assert.equal(r.complete,false);
});
test("standard requisition and approved quote cannot use a material replaced by custom composition",()=>{
 const p={...project,materialPlanning:{...plan,copperKgPrice:10,insulationQuarterPriceMeter:1,insulationThreeEighthPriceMeter:1,ppPriceMeter:1}};
 const req={action:"requisition_create",requisitionId:"r1",scope:"obra",reference:"",note:"Material",items:[{material:"pp",quantity:1}]};
 assert.equal(mutateWorkRequisition(p,req,"op","2026-12-26T18:00:00Z",true).ok,false);
 const records=[{id:"r1",status:"Aprovada para cotação",items:[{material:"pp",quantity:1,unit:"m",catalogProductId:"P"}]}];
 const result=buildWorkQuoteMap(p.materialPlanning,3,records,products,[]);
 assert.equal(result.ready,false);assert.ok(result.lines.some(x=>x.issues.some(i=>i.includes("ficha personalizada"))));
});
