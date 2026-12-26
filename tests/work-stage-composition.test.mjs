import test from "node:test";
import assert from "node:assert/strict";
import {workCompositionErrors,compositionUnitQuantity,workCompositionHouseIds,stageCompositionUnit} from "../lib/work-stage-composition.ts";
import {emptyWorkMaterialPlanning,estimateWorkMaterials} from "../lib/work-material-estimate.ts";
import {stageConsumptionPreview,workStageCandidates} from "../lib/work-stage-consumption.ts";
import {prepareWorkStageWithdrawal} from "../lib/work-stage-withdrawal.ts";
const item=(id,productId,unit,qty,extra={})=>({id,productId,unit,quantityPerHouse:qty,optional:false,customerSupplied:false,...extra});
const half=item("half","P-HALF","kg",1.25),drain=item("drain","P-DRAIN","un.",1),cover=item("cover","P-COVER","un.",1,{optional:true,overrides:{"A-01":0,"A-02":1}});
const stageCompositions=[{stageId:"frigorigena",items:[half,drain]},{stageId:"tampa",items:[cover]}];
const plan={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,inventoryLocationId:"loc",stageCompositions};
const products=[{id:"P-HALF",name:"COBRE 1/2",unitOfMeasure:"kg",status:"Ativo",stockCurrent:10},{id:"P-DRAIN",name:"CAIXA DRENO",unitOfMeasure:"un",status:"Ativo",stockCurrent:10},{id:"P-COVER",name:"TAMPA",unitOfMeasure:"un",status:"Ativo",stockCurrent:10}],works=[{id:"loc",name:"Obra"}];
const ledger=products.flatMap(p=>[{id:"OPEN-STOCK-"+p.id,productId:p.id,quantity:10,kind:"Abertura"},{id:"MOVE-"+p.id,productId:p.id,kind:"Transferência",quantity:0,transferQuantity:10,sourceType:"Estoque central",destinationType:"Obra",destinationId:"loc"}]);
test("composition accepts exact units, arbitrary products and real work house exceptions",()=>{
 assert.deepEqual(workCompositionErrors(stageCompositions,workCompositionHouseIds([{block:"A",houses:2}])),[]);
 assert.equal(stageCompositionUnit("Unidade"),"un.");
 assert.equal(compositionUnitQuantity(cover,"A-01"),0);
 assert.equal(compositionUnitQuantity(cover,"A-03"),null);
 assert.ok(workCompositionErrors(stageCompositions,["A-01"]).length);
 assert.ok(workCompositionErrors([{stageId:"frigorigena",items:[half,{...drain,quantityPerHouse:1.5}]}]).length);
 assert.ok(workCompositionErrors([{stageId:"tampa",items:[{...cover,unit:null}]}]).length);
 assert.ok(workCompositionErrors([{stageId:"tampa",items:[cover,{...cover,id:"other"}]}]).length);
 assert.equal(estimateWorkMaterials(plan,2).errors.length,0);
});
test("configured stage replaces default materials, uses exact products and actual quantities",()=>{
 const p=stageConsumptionPreview(plan,"frigorigena",products,works,ledger,{half:1.1,drain:1},"A-01");
 assert.equal(p.ready,true);assert.deepEqual(p.rows.map(row=>[row.productId,row.planned,row.actual]),[["P-HALF",1.25,1.1],["P-DRAIN",1,1]]);
 assert.equal(stageConsumptionPreview(plan,"frigorigena",products.filter(x=>x.id!=="P-DRAIN"),works,ledger,{half:1.1,drain:1},"A-01").ready,false);
});
test("optional cover requires a per-house decision; zero skips stock and selected cover permits one unit",()=>{
 const absent=stageConsumptionPreview(plan,"tampa",products,works,ledger,{cover:1},"A-03");assert.equal(absent.ready,false);
 const skip=stageConsumptionPreview(plan,"tampa",products,works,ledger,{},"A-01");assert.equal(skip.rows[0].skipped,true);assert.equal(skip.ready,false);
 const include=stageConsumptionPreview(plan,"tampa",products,works,ledger,{cover:1},"A-02");assert.equal(include.ready,true);
});
test("final recorded transition supports cover, but not inferred status",()=>{
 const now="2026-12-26T18:00:00Z",project={blocks:[{block:"A",houses:2}],materialPlanning:plan};
 const h={id:"A-02",block:"A",lot:2,status:"SERVIÇO CONCLUÍDO",history:[{id:"e1",previousStatus:"AG. TAMPA FRIGORÍGENA",status:"SERVIÇO CONCLUÍDO",createdAt:now}]};
 assert.equal(workStageCandidates(project,{houses:[h]})[0].stageId,"tampa");
 assert.equal(workStageCandidates(project,{houses:[{...h,history:[]}]}).length,0);
 const state={_companyId:"tenant",customers:[],serviceOrders:[],moduleRecords:{Produtos:products,Obras:works,"Livro de estoque":ledger,Estoque:[]}};
 const b={unitId:"A-02",stageId:"tampa",eventId:"e1",actual:{cover:1},note:"Instalada",previousConsumptionChecked:true};
 const result=prepareWorkStageWithdrawal(state,"tenant","work",project,{houses:[h]},b,{username:"gestor",can:()=>true},now);
 assert.equal(result.movements[0].productId,"P-COVER");assert.equal(result.movements[0].quantity,1);
});
