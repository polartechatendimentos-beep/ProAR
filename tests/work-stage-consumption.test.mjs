import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {workStageCandidates,stageConsumptionPreview} from "../lib/work-stage-consumption.ts";
const project={blocks:[{block:"A",houses:3}]},date="2026-12-26T17:00:00Z";
const house=(lot,from,to)=>({id:"A-0"+lot,block:"A",lot,status:to,history:[{id:"e"+lot,previousStatus:from,status:to,createdAt:date}]});
test("only explicit latest waiting-to-next-stage transition qualifies, not skipped or inferred completion",()=>{
 const good=house(1,"AG. FRIGORÍGENA","AG. ACABAMENTO"),pipe=house(2,"AG. TUBULAÇÃO FORÇADA","AG. ACABAMENTO EXAUSTÃO"),bad=house(3,"AG. FRIGORÍGENA","SERVIÇO CONCLUÍDO");
 assert.deepEqual(workStageCandidates(project,{houses:[good,pipe,bad]}).map(x=>[x.unitId,x.stageId]),[["A-01","frigorigena"],["A-02","tubulacao"]]);
 assert.equal(workStageCandidates(project,{houses:[{...good,status:"AG. FRIGORÍGENA"}]}).length,0);
 assert.equal(workStageCandidates(project,{houses:[good,good]}).length,0);
});
const plan={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,inventoryLocationId:"loc",remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:10,lossPercent:10,materialCoverage:{exhaustPipe:{reserved:0,incoming:0,catalogProductId:"pipe"}}};
const products=[{id:"pipe",name:"Tubo",unitOfMeasure:"m",status:"Ativo"}],works=[{id:"loc",name:"Reserva"}],ledger=[{id:"e1",productId:"pipe",quantity:10,kind:"Entrada",destinationType:"Obra",destinationId:"loc"}];
const preview=(actual,p=plan,b=ledger)=>stageConsumptionPreview(p,"tubulacao",products,works,b,actual);
test("one house forecast includes allowance but actual remains explicit, never automatic",()=>{
 const a=preview({});assert.equal(a.rows[0].planned,6.6);assert.equal(a.rows[0].actual,null);assert.equal(a.ready,false);
 const b=preview({exhaustPipe:5.5});assert.equal(b.ready,true);assert.equal(b.rows[0].actual,5.5);assert.equal(b.rows[0].balance,10);assert.equal(ledger[0].quantity,10);
});
test("insufficient or unproven localized balance, missing product and unconfirmed composition block preparation",()=>{
 assert.equal(preview({exhaustPipe:11}).ready,false);
 assert.equal(preview({exhaustPipe:1},plan,[]).ready,false);
 assert.equal(preview({exhaustPipe:1},{...plan,materialCoverage:{}}).ready,false);
 assert.equal(preview({exhaustPipe:1},{...plan,quantitiesConfirmed:false}).ready,false);
});
test("customer supplied material never enters a stock movement preview",()=>{
 const r=preview({exhaustPipe:6},{...plan,customerSuppliedMaterials:["exhaustPipe"]});assert.equal(r.rows[0].supplied,true);assert.equal(r.ready,false);
});
test("frigorigenic composition uses copper factors, insulation metres and cable from saved environments",()=>{
 const p={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,environments:[{id:"1",name:"Quarto",copperMeters:5}],copperQuarterKgPerMeter:0.15,copperThreeEighthKgPerMeter:0.203};
 const result=stageConsumptionPreview(p,"frigorigena",[],[],[],{});
 assert.deepEqual(result.rows.map(r=>[r.key,r.planned]),[["copperQuarter",0.75],["copperThreeEighth",1.015],["insulationQuarter",5],["insulationThreeEighth",5],["pp",6]]);
 assert.equal(result.ready,false);
});
